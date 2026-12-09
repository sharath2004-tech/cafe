import { useEffect, useState } from 'react';
import { api, getSession } from '../lib/backend';
import { Camera, Plus, Receipt } from 'lucide-react';

const CATS = ['Milk', 'Beans', 'Packaging', 'Rent', 'Salary', 'Other'];

export function ExpensesView({
  onShowToast,
}: {
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}) {
  const [category, setCategory] = useState('Milk');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [list, setList] = useState<any[]>([]);
  const [busy, setBusy] = useState(false);
  const session = getSession();

  const load = () => {
    if (!session?.outlet) return;
    api('/expenses').then(setList).catch(() => undefined);
  };

  useEffect(() => {
    load();
  }, [session?.outlet?.id]);

  const save = async () => {
    if (!session?.outlet) {
      onShowToast('Sign in to Cloud POS first to log expenses', 'warning');
      return;
    }
    setBusy(true);
    try {
      const f = new FormData();
      f.set('category', category);
      f.set('amount', amount);
      f.set('note', note);
      if (file) f.set('receipt', file);
      const base = (import.meta as any).env?.VITE_API_URL ?? '/api';
      const r = await fetch(`${base}/expenses`, {
        method: 'POST',
        body: f,
        headers: { Authorization: `Bearer ${session.token}` },
      });
      if (!r.ok) throw new Error('Failed to save expense');
      setAmount('');
      setNote('');
      setFile(null);
      onShowToast('Expense logged', 'success');
      load();
    } catch (e) {
      onShowToast((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="p-6 max-w-2xl mx-auto space-y-6">
      <div>
        <h1 className="text-[22px] font-bold text-[#282824]">1-Minute Daily Expense Logger</h1>
        <p className="text-[13px] text-[#63635D]">Log daily cash/UPI purchases with optional receipt photo.</p>
      </div>

      <div className="bg-white rounded-lg border border-[#DEDFD8] p-5 space-y-4">
        <div className="flex flex-wrap gap-2">
          {CATS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3.5 py-2 rounded-md text-[13px] font-semibold border transition-colors ${
                category === c
                  ? 'bg-[#3D580B] border-[#3D580B] text-white'
                  : 'bg-[#F7F6F3] border-[#DEDFD8] text-[#282824]'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-[12px] font-medium text-[#63635D] mb-1">Amount (₹)</label>
            <input
              type="number"
              inputMode="decimal"
              placeholder="0.00"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              className="w-full h-[44px] px-3 rounded border border-[#DEDFD8] text-[16px] font-bold tabular-nums"
            />
          </div>
          <div>
            <label className="block text-[12px] font-medium text-[#63635D] mb-1">Note (optional)</label>
            <input
              type="text"
              placeholder="e.g. Nandini 10L"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              className="w-full h-[44px] px-3 rounded border border-[#DEDFD8] text-[14px]"
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-[13px] text-[#282824] cursor-pointer">
          <Camera className="w-4 h-4 text-[#3D580B]" />
          <span>{file ? `Receipt: ${file.name}` : 'Attach receipt photo (optional)'}</span>
          <input
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>

        <button
          disabled={busy || !Number(amount)}
          onClick={save}
          className="w-full h-[44px] rounded-md bg-[#3D580B] text-white font-semibold flex items-center justify-center gap-2 disabled:opacity-40"
        >
          <Plus className="w-4 h-4" />
          {busy ? 'Saving…' : 'Save Expense'}
        </button>
      </div>

      <div className="bg-white rounded-lg border border-[#DEDFD8] divide-y divide-[#DEDFD8]">
        <div className="px-4 py-3 font-semibold text-[14px] text-[#282824] flex items-center gap-2">
          <Receipt className="w-4 h-4 text-[#3D580B]" />
          Today&apos;s Expenses
        </div>
        {list.length === 0 ? (
          <p className="p-4 text-[13px] text-[#63635D]">No expenses logged today.</p>
        ) : (
          list.map((e) => (
            <div key={e.id} className="px-4 py-3 flex justify-between items-center text-[14px]">
              <div>
                <span className="font-semibold text-[#282824]">{e.category}</span>
                {e.note && <span className="text-[#63635D]"> · {e.note}</span>}
                {e.has_receipt && <span className="ml-2 text-[11px] text-[#3D580B]">📎 Receipt</span>}
              </div>
              <span className="font-bold tabular-nums">₹{Number(e.amount).toLocaleString('en-IN')}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
