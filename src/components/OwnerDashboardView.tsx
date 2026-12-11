import { FormEvent, useEffect, useState } from 'react';
import { api, getSession } from '../lib/backend';
import { Download, TrendingUp, UserPlus, Users } from 'lucide-react';

interface CafeStaffRow {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'CASHIER' | 'KITCHEN';
  is_active: boolean;
}

export function OwnerDashboardView({
  onShowToast,
}: {
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}) {
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState('');
  const [staff, setStaff] = useState<CafeStaffRow[]>([]);
  const [staffName, setStaffName] = useState('');
  const [staffEmail, setStaffEmail] = useState('');
  const [staffPassword, setStaffPassword] = useState('');
  const [staffRole, setStaffRole] = useState<'CASHIER' | 'KITCHEN'>('CASHIER');
  const [addingStaff, setAddingStaff] = useState(false);
  const session = getSession();

  const load = () => {
    if (!session?.outlet) return;
    api('/dashboard').then(setD).catch((e) => setErr(e.message));
    api('/auth/staff').then((rows) => setStaff(Array.isArray(rows) ? rows : [])).catch(() => undefined);
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    setAddingStaff(true);
    try {
      await api('/auth/staff', {
        method: 'POST',
        body: JSON.stringify({
          name: staffName.trim(),
          email: staffEmail.trim(),
          password: staffPassword,
          role: staffRole,
        }),
      });
      setStaffName('');
      setStaffEmail('');
      setStaffPassword('');
      onShowToast(`Added ${staffRole} staff account`, 'success');
      load();
    } catch (e: any) {
      onShowToast(e?.message || 'Failed to add staff', 'error');
    } finally {
      setAddingStaff(false);
    }
  };

  const toggleStaffActive = async (row: CafeStaffRow) => {
    try {
      await api(`/auth/staff/${row.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !row.is_active }),
      });
      onShowToast(`${row.name} ${row.is_active ? 'deactivated' : 'activated'}`, 'info');
      load();
    } catch (e: any) {
      onShowToast(e?.message || 'Failed to update staff', 'error');
    }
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

      {/* Cafe Admin Staff Management (strictly CASHIER & KITCHEN scoped to this cafe_id) */}
      <div className="bg-white rounded-xl border border-[#E3D5BE] overflow-hidden">
        <div className="px-4 py-3 bg-[#FAF6EE] border-b border-[#E3D5BE] flex items-center gap-2 font-semibold text-[14px]">
          <Users className="w-4 h-4 text-[#6E1414]" />
          <span>Cafe Staff Accounts (Cashier &amp; Kitchen)</span>
        </div>
        <form onSubmit={handleAddStaff} className="p-4 grid grid-cols-1 sm:grid-cols-5 gap-2.5 border-b border-[#E3D5BE]">
          <input
            type="text"
            required
            placeholder="Full Name"
            value={staffName}
            onChange={(e) => setStaffName(e.target.value)}
            className="h-10 px-3 rounded-lg border border-[#E3D5BE] text-[13px]"
          />
          <input
            type="email"
            required
            placeholder="staff@cafe.in"
            value={staffEmail}
            onChange={(e) => setStaffEmail(e.target.value)}
            className="h-10 px-3 rounded-lg border border-[#E3D5BE] text-[13px]"
          />
          <input
            type="password"
            required
            minLength={8}
            placeholder="Temp Password"
            value={staffPassword}
            onChange={(e) => setStaffPassword(e.target.value)}
            className="h-10 px-3 rounded-lg border border-[#E3D5BE] text-[13px]"
          />
          <select
            value={staffRole}
            onChange={(e) => setStaffRole(e.target.value as 'CASHIER' | 'KITCHEN')}
            className="h-10 px-3 rounded-lg border border-[#E3D5BE] bg-white text-[13px] font-semibold"
          >
            <option value="CASHIER">CASHIER</option>
            <option value="KITCHEN">KITCHEN</option>
          </select>
          <button
            type="submit"
            disabled={addingStaff}
            className="h-10 px-3 rounded-lg bg-[#6E1414] hover:bg-[#550E0E] text-white text-[13px] font-semibold inline-flex items-center justify-center gap-1.5"
          >
            <UserPlus className="w-4 h-4" />
            Add Staff
          </button>
        </form>
        <div className="divide-y divide-[#E3D5BE]">
          {staff.length === 0 ? (
            <p className="p-4 text-[13px] text-[#6B584C]">No Cashier or Kitchen accounts added yet.</p>
          ) : (
            staff.map((row) => (
              <div key={row.id} className="px-4 py-2.5 flex items-center justify-between gap-2 text-[13px]">
                <div>
                  <span className="font-semibold text-[#2B1B12]">{row.name}</span>
                  <span className="text-[#6B584C] ml-2">{row.email}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-[#FDF4E7] text-[#6E1414] border border-[#E3D5BE]">
                    {row.role}
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleStaffActive(row)}
                    className={`px-2.5 py-1 rounded-lg text-[12px] font-semibold border ${
                      row.is_active
                        ? 'border-[#E3D5BE] text-[#6B584C] hover:text-red-600'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-700'
                    }`}
                  >
                    {row.is_active ? 'Disable' : 'Enable'}
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
