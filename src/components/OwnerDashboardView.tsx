import { useEffect, useState } from 'react';
import { api, getSession } from '../lib/backend';
import { Download, TrendingUp } from 'lucide-react';

export function OwnerDashboardView({
  onShowToast,
}: {
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const session = getSession();

  const load = () => {
    if (!session?.outlet) return;
    api('/dashboard').then(setD).catch((e) => setErr(e.message));
  };

  useEffect(() => {
    load();
    const t = window.setInterval(load, 15000);
    return () => window.clearInterval(t);
  }, [session?.outlet?.id]);

  const exportCsv = async () => {
    if (!session) return;
    const month = new Date().toISOString().slice(0, 7);
    const base = (import.meta as any).env?.VITE_API_URL ?? '/api';
    const r = await fetch(`${base}/export/sales.csv?month=${month}`, {
      headers: { Authorization: `Bearer ${session.token}` },
    });
    if (!r.ok) {
      onShowToast('Failed to export CSV', 'error');
      return;
    }
    const url = URL.createObjectURL(await r.blob());
    Object.assign(document.createElement('a'), { href: url, download: `sales-${month}.csv` }).click();
  };

  if (!session?.outlet) {
    return (
      <div className="p-8 max-w-xl mx-auto text-center text-[#6B584C]">
        Sign in as Outlet Owner (via Cloud POS Login in the sidebar) to view live cloud dashboard, net profit, and Tally CSV export.
      </div>
    );
  }
  if (!d) return <p className="p-6 text-[#6B584C]">{err || 'Loading live dashboard…'}</p>;

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[22px] font-bold text-[#2B1B12] flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-[#6E1414]" />
            Owner Live Dashboard
          </h1>
          <p className="text-[13px] text-[#6B584C]">{session.outlet.name} · Refreshes every 15s</p>
        </div>
        <button
          onClick={exportCsv}
          className="h-[40px] px-4 rounded-md bg-[#6E1414] text-white text-[13px] font-semibold flex items-center gap-2"
        >
          <Download className="w-4 h-4" />
          GST / Tally CSV (This Month)
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-[#6E1414] text-white rounded-xl p-4">
          <div className="text-[12px] opacity-85">Today&apos;s Live Sales · {d.today.orders} orders</div>
          <div className="text-[28px] font-bold tabular-nums">₹{Number(d.today.total).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#E3D5BE] p-4">
          <div className="text-[12px] text-[#6B584C]">Cash Sales</div>
          <div className="text-[24px] font-bold tabular-nums text-[#2B1B12]">₹{Number(d.today.cash).toLocaleString('en-IN')}</div>
        </div>
        <div className="bg-white rounded-xl border border-[#E3D5BE] p-4">
          <div className="text-[12px] text-[#6B584C]">UPI Sales</div>
          <div className="text-[24px] font-bold tabular-nums text-[#2B1B12]">₹{Number(d.today.upi).toLocaleString('en-IN')}</div>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-[#E3D5BE] divide-y divide-[#E3D5BE]">
          <div className="px-4 py-3 font-semibold text-[14px]">Top Items Today</div>
          {d.top_items.length === 0 ? (
            <p className="p-4 text-[13px] text-[#6B584C]">No paid items yet today.</p>
          ) : (
            d.top_items.map((t: any) => (
              <div key={t.name} className="px-4 py-2.5 flex justify-between text-[13px]">
                <span>{t.name} ×{t.qty}</span>
                <b className="tabular-nums">₹{Number(t.revenue).toLocaleString('en-IN')}</b>
              </div>
            ))
          )}
        </div>

        <div className="bg-white rounded-xl border border-[#E3D5BE] divide-y divide-[#E3D5BE]">
          <div className="px-4 py-3 font-semibold text-[14px]">Monthly Net Profit</div>
          <div className="px-4 py-2.5 flex justify-between text-[13px]"><span>Total Sales</span><b>₹{Number(d.month.sales).toLocaleString('en-IN')}</b></div>
          <div className="px-4 py-2.5 flex justify-between text-[13px]"><span>Total Expenses</span><b className="text-[#AD3030]">−₹{Number(d.month.expenses).toLocaleString('en-IN')}</b></div>
          <div className="px-4 py-3 flex justify-between text-[15px] font-bold bg-[#FAF6EE]">
            <span>Net Profit</span>
            <span className={d.month.net_profit >= 0 ? 'text-[#256044]' : 'text-[#AD3030]'}>
              ₹{Number(d.month.net_profit).toLocaleString('en-IN')}
            </span>
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-[#E3D5BE] divide-y divide-[#E3D5BE]">
        <div className="px-4 py-3 font-semibold text-[14px]">Void Log (Today)</div>
        {d.voids.length === 0 ? (
          <p className="p-4 text-[13px] text-[#6B584C]">No post-KOT voids today.</p>
        ) : (
          d.voids.map((v: any, idx: number) => (
            <div key={idx} className="px-4 py-2.5 flex justify-between text-[13px] gap-2">
              <span>{v.qty}× {v.item} — &ldquo;{v.reason}&rdquo;</span>
              <span className="font-semibold tabular-nums text-[#AD3030]">₹{v.amount}</span>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
