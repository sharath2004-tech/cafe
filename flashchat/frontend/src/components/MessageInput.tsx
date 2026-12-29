import { Paperclip, Send } from 'lucide-react';
import { useRef, useState, type FormEvent } from 'react';
import { encryptFileBlob } from '../crypto/mediaCrypto';

const API = (import.meta.env.VITE_API_URL as string | undefined) || '/api';

export function MessageInput({
  token,
  onSend,
  onTyping,
}: {
  token: string;
  onSend: (payload: { body: string; mediaKey?: string; mediaIv?: string; mediaMime?: string }) => Promise<void>;
  onTyping: (isTyping: boolean) => void;
}) {
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const typingTimer = useRef<number | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleChange = (v: string) => {
    setText(v);
    onTyping(true);
    if (typingTimer.current) window.clearTimeout(typingTimer.current);
    typingTimer.current = window.setTimeout(() => onTyping(false), 2000);
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) return;
    setText('');
    onTyping(false);
    await onSend({ body: trimmed });
  };

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    setUploading(true);
    try {
      const { ciphertext, ivBase64 } = await encryptFileBlob(file);
      const res = await fetch(`${API}/media/presign-upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ content_type: 'application/octet-stream' }),
      });
      if (!res.ok) throw new Error('R2/S3 not configured');
      const { key, upload_url } = await res.json();
      await fetch(upload_url, { method: 'PUT', body: ciphertext });
      await onSend({ body: `📎 ${file.name}`, mediaKey: key, mediaIv: ivBase64, mediaMime: file.type });
    } catch (err) {
      console.error('Encrypted upload failed:', err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="p-3 border-t border-slate-800 bg-slate-900 flex items-center gap-2">
      <input
        ref={fileRef}
        type="file"
        className="hidden"
        onChange={(e) => void handleFile(e.target.files?.[0])}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileRef.current?.click()}
        title="Send AES-GCM encrypted file via R2"
        className="w-10 h-10 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer disabled:opacity-50"
      >
        <Paperclip className="w-4 h-4" />
      </button>
      <input
        value={text}
        onChange={(e) => handleChange(e.target.value)}
        placeholder="Type a message (stored locally, instant send)…"
        className="flex-1 h-10 px-4 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-emerald-500"
      />
      <button
        type="submit"
        disabled={!text.trim()}
        className="w-10 h-10 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 flex items-center justify-center cursor-pointer"
      >
        <Send className="w-4 h-4" />
      </button>
    </form>
  );
}
