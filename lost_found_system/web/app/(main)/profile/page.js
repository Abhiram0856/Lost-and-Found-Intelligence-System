'use client';
import { useEffect, useState } from 'react';
import { api, Flash, Loading, fmt } from '@/components/ui';

export default function Profile() {
  const [me, setMe] = useState(null);
  const [f, setF] = useState({ current: '', next: '', confirm: '' });
  const [msg, setMsg] = useState(null);
  useEffect(() => { api('/api/auth/me').then((x) => setMe(x.user)); }, []);

  async function submit(e) {
    e.preventDefault();
    if (f.next !== f.confirm) return setMsg({ type: 'error', text: 'New passwords do not match' });
    try {
      await api('/api/auth/password', { method: 'PATCH', body: f });
      setMsg({ type: 'success', text: 'Password changed. The new bcrypt hash replaced the old one.' });
      setF({ current: '', next: '', confirm: '' });
    } catch (err) { setMsg({ type: 'error', text: err.message }); }
  }

  if (!me) return <Loading />;
  return (
    <>
      <h1>My profile</h1>
      <div className="grid2 even">
        <div className="card">
          <dl>
            <dt>Name</dt><dd>{me.full_name}</dd>
            <dt>E-mail</dt><dd>{me.email}</dd>
            <dt>Role</dt><dd>{me.role}</dd>
            <dt>Department</dt><dd>{me.department || '—'}</dd>
            <dt>Reports / claims</dt><dd>{me.reports} / {me.claims}</dd>
            <dt>Last login</dt><dd>{fmt(me.last_login)}</dd>
          </dl>
        </div>
        <form className="card form" onSubmit={submit}>
          <h2>Change password</h2>
          <Flash msg={msg} />
          <label>Current password<input type="password" required value={f.current} onChange={(e) => setF({ ...f, current: e.target.value })} /></label>
          <label>New password<input type="password" required value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} /></label>
          <label>Confirm new password<input type="password" required value={f.confirm} onChange={(e) => setF({ ...f, confirm: e.target.value })} /></label>
          <button className="primary">Update password</button>
        </form>
      </div>
    </>
  );
}
