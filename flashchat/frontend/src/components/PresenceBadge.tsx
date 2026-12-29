import type { PresenceInfo } from '../ws/syncEngine';

export function PresenceBadge({
  presence,
  isTyping,
}: {
  presence?: PresenceInfo;
  isTyping?: boolean;
}) {
  if (isTyping) {
    return <span className="text-xs font-medium text-emerald-400 animate-pulse">typing…</span>;
  }
  if (presence?.status === 'ONLINE') {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-emerald-400">
        <span className="w-2 h-2 rounded-full bg-emerald-400" />
        online
      </span>
    );
  }
  if (presence?.last_seen) {
    const dt = new Date(presence.last_seen).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    return <span className="text-xs text-slate-400">last seen {dt}</span>;
  }
  return <span className="text-xs text-slate-500">offline</span>;
}
