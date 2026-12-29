import { useLiveQuery } from 'dexie-react-hooks';
import { Check, CheckCheck, Clock } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { chatDb, type LocalChat, type MessageStatus } from '../db/chatDb';
import type { PresenceInfo } from '../ws/syncEngine';
import { PresenceBadge } from './PresenceBadge';

function ReceiptTicks({ status }: { status: MessageStatus }) {
  if (status === 'PENDING') return <Clock className="w-3.5 h-3.5 text-slate-400" />;
  if (status === 'SENT') return <Check className="w-3.5 h-3.5 text-slate-300" />;
  if (status === 'DELIVERED') return <CheckCheck className="w-3.5 h-3.5 text-slate-300" />;
  return <CheckCheck className="w-3.5 h-3.5 text-sky-400" />; // READ (blue double tick)
}

export function ChatWindow({
  chat,
  currentUserId,
  presence,
  isTyping,
}: {
  chat: LocalChat;
  currentUserId: string;
  presence?: PresenceInfo;
  isTyping: boolean;
}) {
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Instant 0ms local read from IndexedDB
  const messages = useLiveQuery(
    () =>
      chatDb.messages
        .where('[chatId+createdAt]')
        .between([chat.id, 0], [chat.id, Number.MAX_SAFE_INTEGER])
        .toArray(),
    [chat.id],
    []
  );

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  return (
    <div className="flex-1 flex flex-col min-h-0">
      <header className="px-5 py-3.5 border-b border-slate-800 bg-slate-900 flex items-center justify-between">
        <div>
          <h2 className="font-bold text-sm text-white">{chat.title}</h2>
          <PresenceBadge presence={presence} isTyping={isTyping} />
        </div>
        <span className="text-[11px] text-slate-500">Stored locally · Ephemeral relay</span>
      </header>

      <div className="flex-1 overflow-y-auto p-5 space-y-2.5 bg-slate-950">
        {messages.map((m) => {
          const mine = m.senderId === currentUserId;
          const time = new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div
                className={`max-w-[72%] px-3.5 py-2 rounded-2xl text-sm shadow-sm ${
                  mine
                    ? 'bg-emerald-700 text-white rounded-br-sm'
                    : 'bg-slate-800 text-slate-100 rounded-bl-sm'
                }`}
              >
                <p className="whitespace-pre-wrap break-words leading-relaxed">{m.body}</p>
                <div className="mt-1 flex items-center justify-end gap-1 text-[10px] text-white/70">
                  <span>{time}</span>
                  {mine && <ReceiptTicks status={m.status} />}
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}
