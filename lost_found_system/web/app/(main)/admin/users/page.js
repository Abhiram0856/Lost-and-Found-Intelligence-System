'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, Pill, Flash, Loading, fmt } from '@/components/ui';

export default function Users() {
  const [d, setD] = useState(null);
  const [filter, setFilter] = useState({ role: '', status: '', q: '' });
  const [msg, setMsg] = useState(null);

  const load = useCallback(() => {
    const p = new URLSearchParams(Object.entries(filter).filter(([, v]) => v));
    api('/api/admin/users?' + p).then(setD).catch((e) => setMsg({ type: 'error', text: e.message }));
  }, [filter]);
  useEffect(() => { load(); }, [load]);

  async function run(fn, text) {
    setMsg(null);
    try { await fn(); setMsg({ type: 'success', text }); load(); }
    catch (e) { setMsg({ type: 'error', text: e.message }); }
  }
  const patch = (u, body, text) => run(() => api(`/api/admin/users/${u.user_id}`, { method: 'PATCH', body }), text);

  return (
    <>
      <h1>Users <small>admin only · v_users_public (no password hashes)</small></h1>
      <Flash msg={msg} />
      <div className="filters">
        <select value={filter.role} onChange={(e) => setFilter({ ...filter, role: e.target.value })}>
          <option value="">All roles</option><option>ADMIN</option><option>STAFF</option><option>STUDENT</option>
        </select>
        <select value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })}>
          <option value="">Any status</option><option>ACTIVE</option><option>BLOCKED</option>
        </select>
        <input placeholder="Name or e-mail" value={filter.q} onChange={(e) => setFilter({ ...filter, q: e.target.value })} />
      </div>
      {!d ? <Loading /> : <>
        <div className="card scroll">
          <table>
            <thead><tr><th>#</th><th>Name</th><th>E-mail</th><th>Department</th><th>Role</th><th>Status</th><th>Reports</th><th>Claims</th><th>Last login</th><th></th></tr></thead>
            <tbody>
              {d.users.map((u) => (
                <tr key={u.user_id}>
                  <td>{u.user_id}</td><td>{u.full_name}</td><td className="small">{u.email}</td><td className="small">{u.department}</td>
                  <td>
                    <select value={u.role} onChange={(e) => patch(u, { role: e.target.value }, `${u.full_name} is now ${e.target.value}.`)}>
                      <option>ADMIN</option><option>STAFF</option><option>STUDENT</option>
                    </select>
                  </td>
                  <td><Pill value={u.account_status === 'ACTIVE' ? 'OPEN' : 'REJECTED'} /> <span className="small">{u.account_status}</span></td>
                  <td>{u.reports}</td><td>{u.claims}</td><td className="small">{fmt(u.last_login) || '—'}</td>
                  <td className="actions">
                    {u.account_status === 'ACTIVE'
                      ? <button onClick={() => patch(u, { account_status: 'BLOCKED' }, `${u.full_name} blocked.`)}>Block</button>
                      : <button onClick={() => patch(u, { account_status: 'ACTIVE' }, `${u.full_name} unblocked.`)}>Unblock</button>}
                    <button className="danger" onClick={() => confirm(`Delete ${u.full_name}?`) && run(() => api(`/api/admin/users/${u.user_id}`, { method: 'DELETE' }), `${u.full_name} deleted.`)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="card scroll">
          <h2>Recent login attempts <small>login_audit · written by sp_record_login</small></h2>
          <table>
            <thead><tr><th>When</th><th>E-mail</th><th>User</th><th>Result</th><th>IP</th></tr></thead>
            <tbody>
              {d.logins.map((l, i) => (
                <tr key={i}><td>{fmt(l.attempted_at)}</td><td>{l.email}</td><td>{l.full_name || '—'}</td>
                  <td>{l.success ? <span className="pill s-approved">success</span> : <span className="pill s-rejected">failed</span>}</td><td>{l.ip_address}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </>}
    </>
  );
}
