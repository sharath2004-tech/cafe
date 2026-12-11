import { useEffect, useState } from 'react';
import { api, getSession } from '../lib/backend';
import { Check, ExternalLink, ShieldCheck, Store, X } from 'lucide-react';

export function SuperAdminView({
  onShowToast,
}: {
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}) {
  const [list, setList] = useState<any[]>([]);
  const [apps, setApps] = useState<any[]>([]);
  const [f, setF] = useState({
    cafe_name: '',
    slug: '',
    owner_name: '',
    owner_email: '',
    owner_username: '',
    owner_pin: '',
    gstin: '',
    paper_width: 80,
    subscription_expires_on: '',
  });
  const session = getSession();

  const load = () => {
    if (session?.role === 'SUPER_ADMIN') {
      api('/admin/outlets').then(setList).catch((e) => onShowToast(e.message, 'error'));
      api('/admin/applications').then(setApps).catch(() => undefined);
    }
  };

  useEffect(() => {
    load();
  }, [session?.role]);

  if (session?.role !== 'SUPER_ADMIN') {
    return (
      <div className="p-8 max-w-xl mx-auto text-center text-[#6B584C]">
        Sign in with a <code>SUPER_ADMIN</code> account to onboard cafes and manage SaaS subscriptions.
      </div>
    );
  }

  const create = async () => {
    if (!f.cafe_name.trim() || !f.owner_name.trim() || !f.owner_username.trim()) {
      onShowToast('Cafe name, owner name, and owner username are required.', 'warning');
      return;
    }
    if (!/^[a-z0-9-]{3,40}$/.test(f.slug)) {
      onShowToast('URL slug must be 3–40 lowercase letters, numbers, or hyphens (e.g. chai-point).', 'warning');
      return;
    }
    if (!/^\d{4,6}$/.test(f.owner_pin)) {
      onShowToast('Owner PIN must be 4 to 6 digits.', 'warning');
      return;
    }
    try {
      await api('/admin/outlets', {
        method: 'POST',
        json: {
          ...f,
          owner_email: f.owner_email.trim().toLowerCase(),
          paper_width: Number(f.paper_width),
          subscription_expires_on: f.subscription_expires_on || null,
        },
      });
      onShowToast(`Cafe onboarded! Storefront: /#/c/${f.slug}`, 'success');
      setF({
        cafe_name: '',
        slug: '',
        owner_name: '',
        owner_email: '',
        owner_username: '',
        owner_pin: '',
        gstin: '',
        paper_width: 80,
        subscription_expires_on: '',
      });
      load();
    } catch (e) {
      onShowToast((e as Error).message, 'error');
    }
  };

  const reviewApp = async (id: string, decision: 'APPROVED' | 'REJECTED') => {
    try {
      const res = await api(`/admin/applications/${id}/review`, {
        method: 'POST',
        json: { decision },
      });
      if (decision === 'APPROVED') {
        onShowToast(`Approved! Live menu link: /#/c/${res.cafe_slug}`, 'success');
      } else {
        onShowToast('Application rejected.', 'info');
      }
      load();
    } catch (e) {
      onShowToast((e as Error).message, 'error');
    }
  };

  const patch = async (id: string, body: object) => {
    try {
      await api(`/admin/outlets/${id}`, { method: 'PATCH', json: body });
      load();
    } catch (e) {
      onShowToast((e as Error).message, 'error');
    }
  };

  const pendingApps = apps.filter((a) => a.status === 'PENDING');

  return (
    <div className="p-6 max-w-4xl mx-auto space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <h1 className="text-[22px] font-bold text-[#2B1B12] flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-[#6E1414]" />
          SaaS Super-Admin
        </h1>
        <a href="#/" className="text-[13px] font-semibold text-[#6E1414] hover:underline">
          Back to Storefront
        </a>
      </div>

      {/* Pending Partner Applications */}
      {pendingApps.length > 0 && (
        <div className="bg-white rounded-xl border border-[#E3D5BE] overflow-hidden">
          <div className="px-4 py-3 bg-[#FDF4E7] border-b border-[#E3D5BE] flex items-center gap-2 text-[13px] font-bold text-[#6E1414]">
            <Store className="w-4 h-4" />
            Pending Cafe Applications ({pendingApps.length})
          </div>
          <div className="divide-y divide-[#E3D5BE]">
            {pendingApps.map((a) => (
              <div key={a.id} className="p-4 flex items-center justify-between gap-4 flex-wrap text-[13px]">
                <div>
                  <div className="font-bold text-[#2B1B12]">{a.cafe_name} <span className="font-normal text-[#6B584C]">· {a.city || 'India'} ({a.table_count} tables)</span></div>
                  <div className="text-[#6B584C] text-[12px] mt-0.5">
                    {a.owner_name} · <b>{a.owner_email}</b> {a.owner_phone ? `· ${a.owner_phone}` : ''}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => reviewApp(a.id, 'APPROVED')}
                    className="h-9 px-3 rounded-lg bg-[#256044] hover:bg-[#1C4B35] text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Approve
                  </button>
                  <button
                    onClick={() => reviewApp(a.id, 'REJECTED')}
                    className="h-9 px-3 rounded-lg border border-[#E3D5BE] text-[#AD3030] hover:bg-[#FDECEC] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                    Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Direct Cafe Onboarding */}
      <div className="bg-white rounded-xl border border-[#E3D5BE] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
        <input placeholder="Cafe name" value={f.cafe_name} onChange={(e) => setF({ ...f, cafe_name: e.target.value })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="URL slug (e.g. chai-point)" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="Owner name" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="Owner email (for OTP / Google login)" type="email" value={f.owner_email} onChange={(e) => setF({ ...f, owner_email: e.target.value })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="Owner username (for Staff PIN)" value={f.owner_username} onChange={(e) => setF({ ...f, owner_username: e.target.value.toLowerCase() })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="Owner PIN (4-6 digits)" value={f.owner_pin} onChange={(e) => setF({ ...f, owner_pin: e.target.value.replace(/\D/g, '') })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="GSTIN (optional)" value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <div className="flex gap-2">
          <select value={f.paper_width} onChange={(e) => setF({ ...f, paper_width: Number(e.target.value) })} className="h-[40px] px-3 border border-[#E3D5BE] rounded bg-white">
            <option value={80}>80mm</option>
            <option value={58}>58mm</option>
          </select>
          <input type="date" value={f.subscription_expires_on} onChange={(e) => setF({ ...f, subscription_expires_on: e.target.value })} className="flex-1 h-[40px] px-3 border border-[#E3D5BE] rounded" />
        </div>
        <button onClick={create} className="sm:col-span-2 h-[42px] bg-[#6E1414] hover:bg-[#550E0E] text-white rounded-md font-semibold cursor-pointer">
          Onboard New Cafe
        </button>
      </div>

      {/* Active Outlets */}
      <div className="bg-white rounded-xl border border-[#E3D5BE] divide-y divide-[#E3D5BE]">
        {list.map((o) => (
          <div key={o.id} className="p-3.5 flex items-center gap-3 flex-wrap text-[13px]">
            <div className="flex-1 min-w-[180px]">
              <b className="text-[#2B1B12]">{o.name}</b>
              <a
                href={`#/c/${o.slug}`}
                className="ml-2 inline-flex items-center gap-1 text-[12px] text-[#6E1414] hover:underline"
              >
                /#/c/{o.slug}
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <input
              type="date"
              defaultValue={o.expires_on ?? ''}
              onBlur={(e) => e.target.value && patch(o.id, { expires_on: e.target.value })}
              className="border border-[#E3D5BE] rounded px-2 py-1"
            />
            <span className={`px-2 py-1 rounded text-[12px] font-semibold ${o.status === 'ACTIVE' ? 'bg-[#EAF5EE] text-[#256044]' : 'bg-[#FDECEC] text-[#AD3030]'}`}>
              {o.status}
            </span>
            <button
              onClick={() => patch(o.id, { status: o.status === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED' })}
              className="px-3 py-1 rounded border border-[#E3D5BE] hover:bg-[#FAF6EE] cursor-pointer"
            >
              {o.status === 'SUSPENDED' ? 'Activate' : 'Suspend'}
            </button>
          </div>
        ))}
        {list.length === 0 && <div className="p-6 text-center text-[#6B584C]">No cafes onboarded yet.</div>}
      </div>
    </div>
  );
}
