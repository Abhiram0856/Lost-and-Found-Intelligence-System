'use client';
import { useCallback, useEffect, useState } from 'react';
import { api, Pill, Score, Flash, Loading, ReportLink, fmt } from '@/components/ui';

export default function Claims() {
  const [d, setD] = useState(null);
  const [me, setMe] = useState(null);
  const [notes, setNotes] = useState({});
  const [msg, setMsg] = useState(null);
  const load = useCallback(() => api('/api/claims').then(setD).catch((e) => setMsg({ type: 'error', text: e.message })), []);
  useEffect(() => { api('/api/auth/me').then((x) => setMe(x.user)); load(); }, [load]);

  async function review(id, approve) {
    setMsg(null);
    try {
      await api(`/api/claims/${id}`, { method: 'PATCH', body: { approve, note: notes[id] || null } });
      setMsg({ type: 'success', text: `Claim #${id} ${approve ? 'approved' : 'rejected'} (sp_review_claim, in one transaction).` });
      load();
    } catch (e) { setMsg({ type: 'error', text: e.message }); }
  }

  if (!d || !me) return <><Flash msg={msg} /><Loading /></>;
  const staff = me.role !== 'STUDENT';
  return (
    <>
      <h1>Claims</h1>
      <Flash msg={msg} />
      {staff && (
        <div className="card scroll">
          <h2>Waiting for review <small>v_pending_claims · competing = COUNT(*) OVER (PARTITION BY item)</small></h2>
          {me.role === 'STAFF' && <p className="small muted">Staff can view claims; only admins can approve or reject.</p>}
          {d.pending.length === 0 ? <p className="muted">No pending claims.</p> : (
            <table>
              <thead><tr><th>#</th><th>Found item</th><th>Claimant</th><th>Proof</th><th>Match</th><th>Competing</th><th></th></tr></thead>
              <tbody>
                {d.pending.map((c) => (
                  <tr key={c.claim_id}>
                    <td>{c.claim_id}</td>
                    <td><ReportLink id={c.found_report_id} title={c.item_title} /><div className="small muted">marks: {c.identifying_marks || '—'}</div></td>
                    <td>{c.claimant_name}<div className="small muted">{fmt(c.claimed_at)}</div></td>
                    <td className="small">{c.proof_details}</td>
                    <td>{c.final_score ? <Score value={c.final_score} /> : <span className="muted small">none</span>}</td>
                    <td>{c.competing > 1 ? <span className="pill s-rejected">{c.competing} claims</span> : 1}</td>
                    <td className="actions">
                      {me.role === 'ADMIN' && <>
                        <input placeholder="note" value={notes[c.claim_id] || ''} onChange={(e) => setNotes({ ...notes, [c.claim_id]: e.target.value })} />
                        <button className="primary" onClick={() => review(c.claim_id, true)}>Approve</button>
                        <button onClick={() => review(c.claim_id, false)}>Reject</button>
                      </>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
      <div className="card scroll">
        <h2>My claims</h2>
        {d.mine.length === 0 ? <p className="muted">You have not claimed any item.</p> : (
          <table>
            <thead><tr><th>#</th><th>Item</th><th>Status</th><th>Submitted</th><th>Decision</th></tr></thead>
            <tbody>
              {d.mine.map((c) => (
                <tr key={c.claim_id}>
                  <td>{c.claim_id}</td><td><ReportLink id={c.found_report_id} title={c.title} /></td><td><Pill value={c.status} /></td>
                  <td>{fmt(c.claimed_at)}</td>
                  <td className="small">{c.status === 'APPROVED' ? `Collect from ${c.held_at || 'the Lost & Found office'}` : c.review_note || ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {staff && (
        <div className="card scroll">
          <h2>Recently reviewed</h2>
          <table>
            <thead><tr><th>#</th><th>Item</th><th>Claimant</th><th>Status</th><th>By</th><th>When</th><th>Note</th></tr></thead>
            <tbody>
              {d.reviewed.map((c) => (
                <tr key={c.claim_id}>
                  <td>{c.claim_id}</td><td><ReportLink id={c.found_report_id} title={c.title} /></td><td>{c.claimant_name}</td>
                  <td><Pill value={c.status} /></td><td>{c.reviewer}</td><td>{fmt(c.reviewed_at)}</td><td className="small">{c.review_note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
