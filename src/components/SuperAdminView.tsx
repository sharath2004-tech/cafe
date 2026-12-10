import { useEffect, useState } from 'react';
import { api, getSession } from '../lib/backend';
import { ShieldCheck } from 'lucide-react';

export function SuperAdminView({
  onShowToast,
}: {
  onShowToast: (msg: string, type?: 'success' | 'warning' | 'error' | 'info') => void;
}) {
  const [list, setList] = useState<any[]>([]);
  const [f, setF] = useState({
    cafe_name: '',
    slug: '',
    owner_name: '',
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
    }
  };

  useEffect(() => {
    load();
  }, [session?.role]);

  if (session?.role !== 'SUPER_ADMIN') {
    return (
      <div className="p-8 max-w-xl mx-auto text-center text-[#6B584C]">
        Sign in with a <code>SUPER_ADMIN</code> account (e.g. <code>admin / 123456</code>) to onboard cafes and manage SaaS subscriptions.
      </div>
    );
  }

  const create = async () => {
    if (!f.cafe_name.trim() || !f.owner_name.trim() || !f.owner_username.trim()) {
      onShowToast('Cafe name, owner name, and owner username are required.', 'warning');
      return;
    }
    if (!/^[a-z0-9-]{3,40}$/.test(f.slug)) {
      onShowToast('URL slug must be 3–40 lowercase letters, numbers, or hyphens (e.g. urban-crave-2).', 'warning');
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
          paper_width: Number(f.paper_width),
          subscription_expires_on: f.subscription_expires_on || null,
        },
      });
      onShowToast('Cafe onboarded', 'success');
      setF({ cafe_name: '', slug: '', owner_name: '', owner_username: '', owner_pin: '', gstin: '', paper_width: 80, subscription_expires_on: '' });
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

  return (
    <div className="p-6 max-w-3xl mx-auto space-y-5">
      <h1 className="text-[22px] font-bold text-[#2B1B12] flex items-center gap-2">
        <ShieldCheck className="w-5 h-5 text-[#6E1414]" />
        SaaS Super-Admin
      </h1>

      <div className="bg-white rounded-xl border border-[#E3D5BE] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-[13px]">
        <input placeholder="Cafe name" value={f.cafe_name} onChange={(e) => setF({ ...f, cafe_name: e.target.value })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="URL slug (e.g. chai-point)" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value.toLowerCase() })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="Owner name" value={f.owner_name} onChange={(e) => setF({ ...f, owner_name: e.target.value })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="Owner username" value={f.owner_username} onChange={(e) => setF({ ...f, owner_username: e.target.value.toLowerCase() })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="Owner PIN (4-6 digits)" value={f.owner_pin} onChange={(e) => setF({ ...f, owner_pin: e.target.value.replace(/\D/g, '') })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <input placeholder="GSTIN (optional)" value={f.gstin} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <select value={f.paper_width} onChange={(e) => setF({ ...f, paper_width: Number(e.target.value) })} className="h-[40px] px-3 border border-[#E3D5BE] rounded bg-white">
          <option value={80}>80mm</option>
          <option value={58}>58mm</option>
        </select>
        <input type="date" value={f.subscription_expires_on} onChange={(e) => setF({ ...f, subscription_expires_on: e.target.value })} className="h-[40px] px-3 border border-[#E3D5BE] rounded" />
        <button onClick={create} className="sm:col-span-2 h-[42px] bg-[#6E1414] text-white rounded-md font-semibold">
          Onboard New Cafe
        </button>
      </div>

      <div className="bg-white rounded-xl border border-[#E3D5BE] divide-y divide-[#E3D5BE]">
        {list.map((o) => (
          <div key={o.id} className="p-3.5 flex items-center gap-3 flex-wrap text-[13px]">
            <div className="flex-1">
              <b className="text-[#2B1B12]">{o.name}</b> <span className="text-[#6B584C]">/{o.slug}</span>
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
              className="px-3 py-1.5 border border-[#E3D5BE] rounded font-medium hover:bg-[#FAF6EE]"
            >
              {o.status === 'SUSPENDED' ? 'Activate' : 'Suspend'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
