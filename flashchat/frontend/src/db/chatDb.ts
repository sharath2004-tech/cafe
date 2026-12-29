/** Local-first IndexedDB storage (Dexie.js). Zero chat history is ever fetched from the backend. */
import Dexie, { type EntityTable } from 'dexie';

export type MessageStatus = 'PENDING' | 'SENT' | 'DELIVERED' | 'READ';

export interface LocalChat {
  id: string; // direct: peer userId, group: groupId
  peerUserId: string;
  isGroup: boolean;
  title: string;
  username?: string;
  lastMessageText: string;
  updatedAt: number;
  unreadCount: number;
  pinned?: boolean;
}

export interface LocalMessage {
  id: string; // client_msg_id (UUID)
  chatId: string;
  senderId: string;
  body: string;
  status: MessageStatus;
  createdAt: number;
  mediaKey?: string;
  mediaIv?: string;
  mediaMime?: string;
  replyToId?: string;
  searchTokens?: string[];
}

export interface OutboxEntry {
  clientMsgId: string;
  chatId: string;
  recipientId: string;
  isGroup: boolean;
  body: string;
  mediaKey?: string;
  mediaIv?: string;
  mediaMime?: string;
  replyToId?: string;
  createdAt: number;
  retryCount: number;
}

class FlashChatDB extends Dexie {
  chats!: EntityTable<LocalChat, 'id'>;
  messages!: EntityTable<LocalMessage, 'id'>;
  outbox!: EntityTable<OutboxEntry, 'clientMsgId'>;

  constructor() {
    super('flashchat_local_v1');
    this.version(1).stores({
      chats: 'id, updatedAt, unreadCount, pinned',
      messages: 'id, chatId, [chatId+createdAt], senderId, status, *searchTokens',
      outbox: 'clientMsgId, chatId, createdAt',
    });
  }
}

export const chatDb = new FlashChatDB();

export function tokenize(text: string): string[] {
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((w) => w.length >= 2)
    )
  ).slice(0, 40);
}
