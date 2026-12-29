import { useLiveQuery } from 'dexie-react-hooks';
import { Plus, Search, Wifi, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { chatDb, type LocalChat } from '../db/chatDb';
import type { ConnectionState } from '../ws/socketClient';

interface DirectoryUser {
  id: string;
  username: string;
  display_name: string;
}

const API = (import.meta.env.VITE_API_URL as string | undefined) || '/api';

export function ChatList({
  token,
  activeChatId,
  connState,
  onSelectChat,
  onLogout,
  currentUserLabel,
}: {
  token: string;
  activeChatId: string | null;
  connState: ConnectionState;
  onSelectChat: (chat: LocalChat) => void;
  onLogout: () => void;
  currentUserLabel: string;
}) {
  const [search, setSearch] = useState('');
  const [directoryOpen, setDirectoryOpen] = useState(false);
  const [directoryUsers, setDirectoryUsers] = useState<DirectoryUser[]>([]);

  // Zero-latency local IndexedDB query (never hits backend!)
  const chats = useLiveQuery(
    () =>
      chatDb.chats
        .orderBy('updatedAt')
        .reverse()
        .filter((c) => !search.trim() || c.title.toLowerCase().includes(search.toLowerCase()))
        .toArray(),
    [search],
    []
  );

  const openDirectory = async () => {
    setDirectoryOpen((v) => !v);
    try {
      const res = await fetch(`${API}/directory/users`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) setDirectoryUsers(await res.json());
    } catch {
      // offline
    }
  };

  const startDirectChat = async (u: DirectoryUser) => {
    const existing = await chatDb.chats.get(u.id);
    const chat: LocalChat = existing || {
      id: u.id,
      peerUserId: u.id,
      isGroup: false,
      title: u.display_name,
      username: u.username,
      lastMessageText: '',
      updatedAt: Date.now(),
      unreadCount: 0,
    };
    if (!existing) await chatDb.chats.put(chat);
    setDirectoryOpen(false);
    onSelectChat(chat);
  };

  return (
    <aside className="w-80 border-r border-slate-800 bg-slate-900 flex flex-col h-full">
      <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="font-bold text-sm text-white truncate">{currentUserLabel}</div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
            {connState === 'online' ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
            <span className="capitalize">{connState}</span>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={openDirectory}
            title="Start new chat"
            className="w-8 h-8 rounded-lg bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 flex items-center justify-center cursor-pointer"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="px-2.5 h-8 rounded-lg border border-slate-700 text-xs text-slate-300 hover:bg-slate-800 cursor-pointer"
          >
            Logout
          </button>
        </div>
      </div>

      {directoryOpen && (
        <div className="p-3 border-b border-slate-800 bg-slate-950/70 space-y-1.5 max-h-48 overflow-y-auto">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Directory</div>
          {directoryUsers.length === 0 ? (
            <div className="text-xs text-slate-500 py-1">No other users registered yet.</div>
          ) : (
            directoryUsers.map((u) => (
              <button
                key={u.id}
                type="button"
                onClick={() => void startDirectChat(u)}
                className="w-full text-left px-2.5 py-2 rounded-lg hover:bg-slate-800 flex items-center justify-between text-xs cursor-pointer"
              >
                <span className="font-medium text-white">{u.display_name}</span>
                <span className="text-slate-400">@{u.username}</span>
              </button>
            ))
          )}
        </div>
      )}

      <div className="p-3 border-b border-slate-800">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-500 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search local chats…"
            className="w-full h-9 pl-9 pr-3 rounded-lg bg-slate-950 border border-slate-800 text-xs text-white focus:outline-none focus:border-emerald-500"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-slate-800/60">
        {chats.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No local conversations yet. Click <b>+</b> to message someone.
          </div>
        ) : (
          chats.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => onSelectChat(c)}
              className={`w-full text-left px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                activeChatId === c.id ? 'bg-slate-800/80' : 'hover:bg-slate-800/40'
              }`}
            >
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-sm text-white truncate">{c.title}</div>
                <div className="text-xs text-slate-400 truncate mt-0.5">{c.lastMessageText || 'No messages yet'}</div>
              </div>
              {c.unreadCount > 0 && (
                <span className="min-w-5 h-5 px-1.5 rounded-full bg-emerald-500 text-slate-950 text-[11px] font-bold flex items-center justify-center">
                  {c.unreadCount}
                </span>
              )}
            </button>
          ))
        )}
      </div>
    </aside>
  );
}
