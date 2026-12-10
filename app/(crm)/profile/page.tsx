'use client';

import { useState } from 'react';
import { toast } from 'sonner';
import { CRM_API, errMsg } from '../../../lib/api';
import { useCrm, useAppDispatch } from '../../../lib/store/store';
import { setUser } from '../../../lib/store/slices/authSlice';
import { Button, Card, Field, Input, Avatar } from '../../../components/ui';

export default function ProfilePage() {
  const dispatch = useAppDispatch();
  const { user } = useCrm();
  const [form, setForm] = useState({ name: user?.name || '', email: user?.email || '', phone: user?.phone || '' });
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [saving, setSaving] = useState(false);

  const saveProfile = async () => {
    setSaving(true);
    try { const u = await CRM_API.updateProfile(form); dispatch(setUser(u)); toast.success('Profile saved'); }
    catch (e) { toast.error(errMsg(e)); } finally { setSaving(false); }
  };

  const changePassword = async () => {
    if (pw.newPassword.length < 6) return toast.error('New password must be at least 6 characters');
    if (pw.newPassword !== pw.confirm) return toast.error('Passwords do not match');
    try {
      await CRM_API.updateProfile({ currentPassword: pw.currentPassword, newPassword: pw.newPassword });
      setPw({ currentPassword: '', newPassword: '', confirm: '' });
      toast.success('Password changed');
    } catch (e) { toast.error(errMsg(e)); }
  };

  return (
    <div className="max-w-2xl space-y-6 animate-in fade-in duration-200">
      <Card title="My details">
        <div className="flex items-center gap-4 mb-5">
          <Avatar name={user?.name || user?.username || '?'} size="lg" />
          <div><div className="text-lg text-text-primary">{user?.name || user?.username}</div><div className="text-xs text-text-muted capitalize">@{user?.username} · {user?.role}</div></div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Full name"><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
          <Field label="Email"><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Mobile number" hint="Cloud telephony rings this number first when you click Call" className="sm:col-span-2">
            <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="e.g. 9876543210" />
          </Field>
        </div>
        <div className="mt-5 flex justify-end"><Button variant="primary" loading={saving} onClick={saveProfile}>Save</Button></div>
      </Card>
      <Card title="Change password">
        <div className="grid grid-cols-1 gap-4">
          <Field label="Current password"><Input type="password" value={pw.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} /></Field>
          <Field label="New password"><Input type="password" value={pw.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} /></Field>
          <Field label="Confirm new password"><Input type="password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
        </div>
        <div className="mt-5 flex justify-end"><Button variant="primary" onClick={changePassword}>Update password</Button></div>
      </Card>
    </div>
  );
}
