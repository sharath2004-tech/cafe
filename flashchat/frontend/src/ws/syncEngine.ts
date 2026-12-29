/** Local-first SyncEngine: optimistic IndexedDB writes, offline outbox flush, ACKs, presence & typing. */
import { chatDb, tokenize, type LocalChat, type MessageStatus } from '../db/chatDb';
import { ResilientSocketClient, type ConnectionState } from './socketClient';

export interface PresenceInfo {
  status: 'ONLINE' | 'OFFLINE';
  last_seen: number | null;
}

export class SyncEngine {
  private socket: ResilientSocketClient;
  private currentUserId = '';
  private activeChatId: string | null = null;
  private onPresence: (map: Record<string, PresenceInfo>) => void;
  private onTyping: (chatId: string, userId: string, isTyping: boolean) => void;
  private onConnChange: (state: ConnectionState) => void;

  constructor(opts: {
    onPresence: (map: Record<string, PresenceInfo>) => void;
    onTyping: (chatId: string, userId: string, isTyping: boolean) => void;
    onConnChange: (state: ConnectionState) => void;
  }) {
    this.onPresence = opts.onPresence;
    this.onTyping = opts.onTyping;
    this.onConnChange = opts.onConnChange;
    this.socket = new ResilientSocketClient(
      (frame) => void this.handleIncomingFrame(frame),
      (state) => {
        this.onConnChange(state);
        if (state === 'online') {
          void this.flushOutbox();
        }
      }
    );
  }

  start(userId: string, token: string) {
    this.currentUserId = userId;
    this.socket.connect(token);
  }

  stop() {
    this.socket.disconnect();
  }

  setActiveChat(chatId: string | null) {
    this.activeChatId = chatId;
    if (chatId) {
      void this.markChatRead(chatId);
    }
  }

  queryPresence(userIds: string[]) {
    if (userIds.length) {
      this.socket.send({ type: 'presence.query', user_ids: userIds });
    }
  }

  sendTyping(chatId: string, recipientId: string, isTyping: boolean) {
    this.socket.send({ type: 'typing', chat_id: chatId, recipient_id: recipientId, is_typing: isTyping });
  }

  /** Step 1: Optimistically save locally to IndexedDB (PENDING) + outbox, then push over WS. */
  async sendMessage(params: {
    chat: LocalChat;
    body: string;
    mediaKey?: string;
    mediaIv?: string;
    mediaMime?: string;
    replyToId?: string;
  }) {
    const clientMsgId = crypto.randomUUID();
    const now = Date.now();

    await chatDb.transaction('rw', chatDb.messages, chatDb.chats, chatDb.outbox, async () => {
      await chatDb.messages.put({
        id: clientMsgId,
        chatId: params.chat.id,
        senderId: this.currentUserId,
        body: params.body,
        status: 'PENDING',
        createdAt: now,
        mediaKey: params.mediaKey,
        mediaIv: params.mediaIv,
        mediaMime: params.mediaMime,
        replyToId: params.replyToId,
        searchTokens: tokenize(params.body),
      });
      await chatDb.chats.put({
        ...params.chat,
        lastMessageText: params.body || (params.mediaKey ? '📎 Encrypted attachment' : ''),
        updatedAt: now,
      });
      await chatDb.outbox.put({
        clientMsgId,
        chatId: params.chat.id,
        recipientId: params.chat.peerUserId,
        isGroup: params.chat.isGroup,
        body: params.body,
        mediaKey: params.mediaKey,
        mediaIv: params.mediaIv,
        mediaMime: params.mediaMime,
        replyToId: params.replyToId,
        createdAt: now,
        retryCount: 0,
      });
    });

    await this.flushOutbox();
  }

  /** Flush all queued offline messages upon reconnect. */
  async flushOutbox() {
    if (!this.socket.isOpen()) return;
    const queued = await chatDb.outbox.orderBy('createdAt').toArray();
    for (const item of queued) {
      const ok = this.socket.send({
        type: 'msg.send',
        client_msg_id: item.clientMsgId,
        chat_id: item.chatId,
        recipient_id: item.recipientId,
        is_group: item.isGroup,
        body: item.body,
        media_key: item.mediaKey,
        media_iv: item.mediaIv,
        media_mime: item.mediaMime,
        reply_to_id: item.replyToId,
        created_at: item.createdAt,
      });
      if (!ok) break;
    }
  }

  async markChatRead(chatId: string) {
    await chatDb.chats.update(chatId, { unreadCount: 0 });
    const unread = await chatDb.messages
      .where('[chatId+createdAt]')
      .between([chatId, 0], [chatId, Number.MAX_SAFE_INTEGER])
      .filter((m) => m.senderId !== this.currentUserId && m.status !== 'READ')
      .toArray();
    for (const msg of unread) {
      await chatDb.messages.update(msg.id, { status: 'READ' });
      this.socket.send({
        type: 'msg.ack',
        msg_id: msg.id,
        sender_id: msg.senderId,
        chat_id: chatId,
        status: 'READ',
      });
    }
  }

  private async handleIncomingFrame(frame: Record<string, any>) {
    const ftype = frame.type;

    if (ftype === 'msg.status') {
      const id = frame.msg_id || frame.client_msg_id;
      const nextStatus = frame.status as MessageStatus;
      const rank: Record<MessageStatus, number> = { PENDING: 0, SENT: 1, DELIVERED: 2, READ: 3 };
      const existing = await chatDb.messages.get(id);
      if (existing && rank[nextStatus] > rank[existing.status]) {
        await chatDb.messages.update(id, { status: nextStatus });
      }
      if (nextStatus === 'SENT' || nextStatus === 'DELIVERED' || nextStatus === 'READ') {
        await chatDb.outbox.delete(id);
      }
      return;
    }

    if (ftype === 'msg.new' || ftype === 'msg.sync') {
      const isSync = ftype === 'msg.sync';
      const chatId = frame.is_group ? frame.chat_id : isSync ? frame.chat_id : frame.sender_id;
      const isActive = this.activeChatId === chatId;
      const initialStatus: MessageStatus = isSync ? 'SENT' : isActive ? 'READ' : 'DELIVERED';

      await chatDb.transaction('rw', chatDb.messages, chatDb.chats, async () => {
        const exists = await chatDb.messages.get(frame.msg_id);
        if (!exists) {
          await chatDb.messages.put({
            id: frame.msg_id,
            chatId,
            senderId: frame.sender_id,
            body: frame.body || '',
            status: initialStatus,
            createdAt: frame.created_at || Date.now(),
            mediaKey: frame.media_key || undefined,
            mediaIv: frame.media_iv || undefined,
            mediaMime: frame.media_mime || undefined,
            replyToId: frame.reply_to_id || undefined,
            searchTokens: tokenize(frame.body || ''),
          });
        }
        const chat = await chatDb.chats.get(chatId);
        await chatDb.chats.put({
          id: chatId,
          peerUserId: chat?.peerUserId || (frame.is_group ? chatId : frame.sender_id),
          isGroup: Boolean(frame.is_group),
          title: chat?.title || (frame.is_group ? 'Group Chat' : `User ${String(frame.sender_id).slice(0, 6)}`),
          username: chat?.username,
          lastMessageText: frame.body || (frame.media_key ? '📎 Encrypted attachment' : ''),
          updatedAt: frame.created_at || Date.now(),
          unreadCount: isSync || isActive ? 0 : (chat?.unreadCount || 0) + 1,
        });
      });

      // Immediately ACK receipt -> server permanently XDELs from Redis Stream!
      if (!isSync) {
        this.socket.send({
          type: 'msg.ack',
          msg_id: frame.msg_id,
          stream_id: frame.stream_id || null,
          sender_id: frame.sender_id,
          chat_id: chatId,
          status: isActive ? 'READ' : 'DELIVERED',
        });
      }
      return;
    }

    if (ftype === 'typing') {
      this.onTyping(frame.chat_id, frame.user_id, Boolean(frame.is_typing));
      return;
    }

    if (ftype === 'presence.state') {
      this.onPresence(frame.users || {});
    }
  }
}
