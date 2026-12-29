import { useEffect, useRef, useState } from 'react';
import { AuthScreen, type AuthSession } from './components/AuthScreen';
import { ChatList } from './components/ChatList';
import { ChatWindow } from './components/ChatWindow';
import { MessageInput } from './components/MessageInput';
import type { LocalChat } from './db/chatDb';
import type { ConnectionState } from './ws/socketClient';
import { SyncEngine, type PresenceInfo } from './ws/syncEngine';

const SESSION_KEY = 'flashchat_session_v1';

export default function App() {
  const [session, setSession] = useState<AuthSession | null>(() => {
    try {
      return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    } catch {
      return null;
    }
  });
  const [activeChat, setActiveChat] = useState<LocalChat | null>(null);
  const [connState, setConnState] = useState<ConnectionState>('offline');
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceInfo>>({});
  const [typingMap, setTypingMap] = useState<Record<string, boolean>>({});
  const engineRef = useRef<SyncEngine | null>(null);

  useEffect(() => {
    if (!session) return;
    const engine = new SyncEngine({
      onConnChange: setConnState,
      onPresence: (map) => setPresenceMap((prev) => ({ ...prev, ...map })),
      onTyping: (chatId, _userId, isTyping) => {
        setTypingMap((prev) => ({ ...prev, [chatId]: isTyping }));
      },
    });
    engineRef.current = engine;
    engine.start(session.user.id, session.token);
    return () => {
      engine.stop();
      engineRef.current = null;
    };
  }, [session]);

  useEffect(() => {
    engineRef.current?.setActiveChat(activeChat?.id || null);
    if (activeChat && !activeChat.isGroup) {
      engineRef.current?.queryPresence([activeChat.peerUserId]);
    }
  }, [activeChat]);

  const handleAuth = (s: AuthSession) => {
    localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    setSession(s);
  };

  const handleLogout = () => {
    localStorage.removeItem(SESSION_KEY);
    setSession(null);
    setActiveChat(null);
  };

  if (!session) {
    return <AuthScreen onAuth={handleAuth} />;
  }

  return (
    <div className="h-screen flex bg-slate-950 text-slate-100 overflow-hidden">
      <ChatList
        token={session.token}
        activeChatId={activeChat?.id || null}
        connState={connState}
        onSelectChat={setActiveChat}
        onLogout={handleLogout}
        currentUserLabel={session.user.display_name}
      />

      <main className="flex-1 flex flex-col min-w-0">
        {activeChat ? (
          <>
            <ChatWindow
              chat={activeChat}
              currentUserId={session.user.id}
              presence={presenceMap[activeChat.peerUserId]}
              isTyping={Boolean(typingMap[activeChat.id])}
            />
            <MessageInput
              token={session.token}
              onTyping={(t) => engineRef.current?.sendTyping(activeChat.id, activeChat.peerUserId, t)}
              onSend={async (p) => {
                await engineRef.current?.sendMessage({ chat: activeChat, ...p });
              }}
            />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-sm text-slate-500">
            Select a conversation or click <b>+</b> to start chatting.
          </div>
        )}
      </main>
    </div>
  );
}
