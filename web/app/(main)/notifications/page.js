'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { api, Flash, Loading, fmt } from '@/components/ui';

export default function Notifications() {
  const [rows, setRows] = useState(null);
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api('/api/notifications').then((d) => setRows(d.rows)), []);
  useEffect(() => { load(); }, [load]);

  async function run(fn, text) {
    try { const r = await fn(); setMsg({ type: 'success', text: text(r) }); load(); }
    catch (e) { setMsg({ type: 'error', text: e.message }); }
  }

  if (!rows) return <Loading />;
  return (
    <>
      <div className="split">
        <h1>Notifications <small>inserted by database triggers</small></h1>
        <span className="actions">
          <button onClick={() => run(() => api('/api/notifications', { method: 'PATCH' }), (r) => `${r.updated} marked as read.`)}>Mark all read</button>
          <button className="danger" onClick={() => run(() => api('/api/notifications', { method: 'DELETE' }), (r) => `${r.deleted} read notification(s) deleted.`)}>Delete read</button>
        </span>
      </div>
      <Flash msg={msg} />
      <div className="card">
        {rows.length === 0 && <p className="muted">Nothing here.</p>}
        <ul className="feed big">
          {rows.map((n) => (
            <li key={n.notification_id} className={n.is_read ? '' : 'new'}>
              <div className="split">
                <span>{n.link ? <Link href={n.link}>{n.message}</Link> : n.message} <span className="muted small">· {fmt(n.created_at)}</span></span>
                <button className="small" onClick={() => run(() => api(`/api/notifications/${n.notification_id}`, { method: 'DELETE' }), () => 'Deleted.')}>✕</button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
