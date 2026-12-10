'use client';

import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { UserPlus, Pencil, ShieldCheck } from 'lucide-react';
import { CRM_API, UserState, errMsg, timeAgo } from '../../../lib/api';
import { useCrm, useAppDispatch } from '../../../lib/store/store';
import { setUsers } from '../../../lib/store/slices/crmSlice';
import { Button, Card, Loading, Modal, Field, Input, Select, Avatar, Empty, cx } from '../../../components/ui';

const empty = { username: '', name: '', email: '', phone: '', password: '', role: 'agent', dailyCallTarget: '' };

export default function TeamPage() {
  const dispatch = useAppDispatch();
  const { isManager, isAdmin, user: me } = useCrm();
  const [users, setList] = useState<UserState[] | null>(null);
  const [modal, setModal] = useState<{ open: boolean; user?: UserState | null }>({ open: false });
  const [form, setForm] = useState(empty);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    try {
      const all = await CRM_API.listUsers();
      setList(all);
      dispatch(setUsers(all.filter((u) => u.isActive)));
    } catch (e) { toast.error(errMsg(e)); }
  }, [dispatch]);
  useEffect(() => { load(); }, [load]);

  const open = (u?: UserState) => {
    setForm(u ? { username: u.username, name: u.name || '', email: u.email, phone: u.phone || '', password: '', role: u.role, dailyCallTarget: String(u.dailyCallTarget || '') } : empty);
    setModal({ open: true, user: u || null });
  };

  const save = async () => {
    setSaving(true);
    try {
      const body = { name: form.name, email: form.email, phone: form.phone, role: form.role as UserState['role'], dailyCallTarget: Number(form.dailyCallTarget) || 0 };
      if (modal.user) await CRM_API.updateUser(modal.user._id, { ...body, ...(form.password ? { password: form.password } : {}) });
      else await CRM_API.createUser({ ...body, username: form.username, password: form.password });
      toast.success(modal.user ? 'User updated' : 'User created');
      setModal({ open: false }); load();
    } catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };

  const toggleActive = async (u: UserState) => {
    try { await CRM_API.updateUser(u._id, { isActive: !u.isActive }); toast.success(u.isActive ? 'User deactivated' : 'User activated'); load(); }
    catch (e) { toast.error(errMsg(e)); }
  };

  if (!isManager) return <Empty title="Only managers and admins can manage the team." />;
  if (!users) return <Loading />;

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs flex-1 min-w-[200px]">Admins manage everything · Managers see all leads and the team · Agents see only leads assigned to them.</p>
        <Button variant="primary" onClick={() => open()}><UserPlus className="w-4 h-4" />Add user</Button>
      </div>
      <Card bodyClassName="p-0">
        {/* Phones: card list */}
        <ul className="md:hidden divide-y divide-border-faint">
          {users.map((u) => (
            <li key={u._id} className={cx('px-4 py-3.5 space-y-2.5', !u.isActive && 'opacity-50')}>
              <div className="flex items-start gap-3">
                <Avatar name={u.name || u.username} size="sm" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-text-primary font-medium text-sm break-words">{u.name || u.username}</span>
                    <span className={cx('text-[10px] px-2 py-0.5 rounded-full border', u.isActive ? 'text-emerald-400 border-emerald-500/30' : 'text-text-muted border-border-subtle')}>{u.isActive ? 'Active' : 'Inactive'}</span>
                  </div>
                  <div className="text-[11px] text-text-muted break-all">@{u.username}{u.email ? ` · ${u.email}` : ''}</div>
                  <div className="text-[11px] text-text-secondary capitalize mt-0.5">
                    {u.role === 'admin' && <ShieldCheck className="w-3.5 h-3.5 inline text-gold mr-1" />}{u.role}
                    {u.phone && <span className="normal-case text-text-muted"> · {u.phone}</span>}
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-bg-primary/30 border border-border-faint py-1.5"><div className="text-sm text-text-primary tabular-nums">{u.leadCount ?? 0}</div><div className="text-[10px] text-text-muted">Leads</div></div>
                <div className="rounded-lg bg-bg-primary/30 border border-border-faint py-1.5"><div className="text-sm text-text-primary tabular-nums">{u.pendingTasks ?? 0}</div><div className="text-[10px] text-text-muted">Pending tasks</div></div>
                <div className="rounded-lg bg-bg-primary/30 border border-border-faint py-1.5"><div className="text-sm text-text-primary tabular-nums">{u.dailyCallTarget || '—'}</div><div className="text-[10px] text-text-muted">Call target</div></div>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] text-text-muted">Last login: {u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</span>
                {(isAdmin || u.role !== 'admin') && (
                  <div className="flex gap-1">
                    <Button size="sm" variant="ghost" aria-label="Edit user" onClick={() => open(u)}><Pencil className="w-3.5 h-3.5" /></Button>
                    {u._id !== me?._id && <Button size="sm" variant={u.isActive ? 'danger' : 'success'} onClick={() => toggleActive(u)}>{u.isActive ? 'Deactivate' : 'Activate'}</Button>}
                  </div>
                )}
              </div>
            </li>
          ))}
        </ul>

        {/* Tablet and desktop: table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead>
              <tr className="border-b border-border-subtle text-[11px] uppercase text-text-muted tracking-wider bg-bg-secondary/40">
                <th className="py-3 px-5">User</th><th className="py-3 px-4">Role</th><th className="py-3 px-4">Phone</th>
                <th className="py-3 px-4 text-right">Leads</th><th className="py-3 px-4 text-right">Pending tasks</th><th className="py-3 px-4 text-right">Call target</th>
                <th className="py-3 px-4">Last login</th><th className="py-3 px-4">Status</th><th className="py-3 px-4" />
              </tr>
            </thead>
            <tbody className="divide-y divide-border-faint">
              {users.map((u) => (
                <tr key={u._id} className={cx('hover:bg-card-bg-hover', !u.isActive && 'opacity-50')}>
                  <td className="py-3 px-5">
                    <div className="flex items-center gap-3">
                      <Avatar name={u.name || u.username} size="sm" />
                      <div><div className="text-text-primary font-medium">{u.name || u.username}</div><div className="text-[11px] text-text-muted">@{u.username} · {u.email}</div></div>
                    </div>
                  </td>
                  <td className="py-3 px-4 capitalize text-xs">{u.role === 'admin' && <ShieldCheck className="w-3.5 h-3.5 inline text-gold mr-1" />}{u.role}</td>
                  <td className="py-3 px-4 text-xs text-text-secondary">{u.phone || <span className="text-text-faint">—</span>}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{u.leadCount ?? 0}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{u.pendingTasks ?? 0}</td>
                  <td className="py-3 px-4 text-right tabular-nums">{u.dailyCallTarget || '—'}</td>
                  <td className="py-3 px-4 text-xs text-text-muted">{u.lastLoginAt ? timeAgo(u.lastLoginAt) : 'Never'}</td>
                  <td className="py-3 px-4">
                    <span className={cx('text-[11px] px-2 py-0.5 rounded-full border', u.isActive ? 'text-emerald-400 border-emerald-500/30' : 'text-text-muted border-border-subtle')}>{u.isActive ? 'Active' : 'Inactive'}</span>
                  </td>
                  <td className="py-3 px-4">
                    {(isAdmin || u.role !== 'admin') && (
                      <div className="flex gap-1 justify-end">
                        <Button size="sm" variant="ghost" aria-label="Edit user" onClick={() => open(u)}><Pencil className="w-3.5 h-3.5" /></Button>
                        {u._id !== me?._id && <Button size="sm" variant={u.isActive ? 'danger' : 'success'} onClick={() => toggleActive(u)}>{u.isActive ? 'Deactivate' : 'Activate'}</Button>}
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modal.open} onClose={() => setModal({ open: false })} title={modal.user ? 'Edit user' : 'Add user'} icon={<UserPlus className="w-4 h-4" />}
        footer={<><Button onClick={() => setModal({ open: false })}>Cancel</Button><Button variant="primary" loading={saving} onClick={save}>Save</Button></>}>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Username" required><Input value={form.username} disabled={!!modal.user} onChange={(e) => setForm({ ...form, username: e.target.value })} placeholder="e.g. ravi" /></Field>
          <Field label="Full name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Email" required><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Mobile" hint="Used for click-to-call bridging"><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
          <Field label="Role">
            <Select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
              options={[{ value: 'agent', label: 'Agent' }, { value: 'manager', label: 'Manager' }, ...(isAdmin ? [{ value: 'admin', label: 'Admin' }] : [])]} />
          </Field>
          <Field label="Daily call target"><Input type="number" min={0} value={form.dailyCallTarget} onChange={(e) => setForm({ ...form, dailyCallTarget: e.target.value })} /></Field>
          <Field label={modal.user ? 'New password (optional)' : 'Password'} required={!modal.user} className="sm:col-span-2">
            <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="Min 6 characters" />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
