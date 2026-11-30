'use client';
import Link from 'next/link';
import { use, useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, Pill, Score, Flash, Loading, ReportLink, fmt } from '@/components/ui';

export default function ReportDetail({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const [d, setD] = useState(null);
  const [me, setMe] = useState(null);
  const [msg, setMsg] = useState(null);
  const [edit, setEdit] = useState(null);
  const [proof, setProof] = useState('');

  const load = useCallback(() => {
    api(`/api/reports/${id}`).then(setD).catch((e) => setMsg({ type: 'error', text: e.message }));
  }, [id]);

  useEffect(() => {
    const f = sessionStorage.getItem('flash');
    if (f) { setMsg({ type: 'success', text: f }); sessionStorage.removeItem('flash'); }
    api('/api/auth/me').then((x) => setMe(x.user)).catch(() => {});
    load();
  }, [load]);

  async function act(fn, success) {
    setMsg(null);
    try {
      const r = await fn();
      setMsg({ type: 'success', text: typeof success === 'function' ? success(r) : success });
      load();
      return true;
    } catch (e) {
      setMsg({ type: 'error', text: e.message });
      return false;
    }
  }

  if (!d) return <><Flash msg={msg} /><Loading /></>;
  const r = d.report;
  const isAdmin = me?.role === 'ADMIN';
  const myClaim = d.claims.find((c) => c.claimant_id === me?.user_id);
  const confirmedMatch = d.matches.find((m) => m.status === 'CONFIRMED' && m.lost_owner_id === me?.user_id);
  const canClaim = r.report_type === 'FOUND' && ['OPEN', 'MATCHED'].includes(r.status)
    && me && r.reporter_id !== me.user_id && !myClaim;

  return (
    <>
      <p className="small"><Link href="/reports">‹ All reports</Link></p>
      <div className="split">
        <h1>#{r.report_id} {r.title} <Pill value={r.report_type} kind="type" /> <Pill value={r.status} /></h1>
        <span className="actions">
          {d.canEdit && r.status === 'OPEN' && !edit && (
            <button onClick={() => setEdit({ title: r.title, description: r.description, color: r.color || '', brand: r.brand || '', identifying_marks: r.identifying_marks || '' })}>Edit</button>
          )}
          {d.canEdit && r.status === 'OPEN' && (
            <button className="danger" onClick={async () => {
              if (!confirm('Delete this report? This cannot be undone.')) return;
              try { await api(`/api/reports/${id}`, { method: 'DELETE' }); router.push('/reports?mine=1'); }
              catch (e) { setMsg({ type: 'error', text: e.message }); }
            }}>Delete</button>
          )}
          {isAdmin && ['OPEN', 'EXPIRED'].includes(r.status) && (
            <button onClick={() => act(() => api(`/api/reports/${id}`, { method: 'PATCH', body: { status: 'CLOSED' } }), 'Report closed.')}>Close (admin)</button>
          )}
          {isAdmin && r.status === 'CLOSED' && (
            <button onClick={() => act(() => api(`/api/reports/${id}`, { method: 'PATCH', body: { status: 'OPEN' } }), 'Report re-opened.')}>Re-open (admin)</button>
          )}
          {r.status === 'OPEN' && (
            <button onClick={() => act(() => api(`/api/reports/${id}/rematch`, { method: 'POST' }), (x) => `Matching re-run: ${x.stored} candidate(s) above the threshold.`)}>Re-run AI matching</button>
          )}
        </span>
      </div>
      <Flash msg={msg} />

      {edit && (
        <form className="card form" onSubmit={async (e) => {
          e.preventDefault();
          if (await act(() => api(`/api/reports/${id}`, { method: 'PATCH', body: edit }), (x) => `Saved. Vector re-indexed; ${x.matches_stored} match(es) above the threshold.`)) setEdit(null);
        }}>
          <h2>Edit item description</h2>
          <label>Title<input required minLength={3} value={edit.title} onChange={(e) => setEdit({ ...edit, title: e.target.value })} /></label>
          <label>Description<textarea required minLength={10} rows={3} value={edit.description} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></label>
          <div className="row">
            <label>Colour<input value={edit.color} onChange={(e) => setEdit({ ...edit, color: e.target.value })} /></label>
            <label>Brand<input value={edit.brand} onChange={(e) => setEdit({ ...edit, brand: e.target.value })} /></label>
            <label>Marks<input value={edit.identifying_marks} onChange={(e) => setEdit({ ...edit, identifying_marks: e.target.value })} /></label>
          </div>
          <span className="actions"><button className="primary">Save</button><button type="button" onClick={() => setEdit(null)}>Cancel</button></span>
        </form>
      )}

      <div className="grid2">
        <div className="card">
          <p>{r.description}</p>
          <dl>
            <dt>Category</dt><dd>{r.category_path}</dd>
            <dt>Colour / brand</dt><dd>{[r.color, r.brand].filter(Boolean).join(' · ') || '—'}</dd>
            <dt>Marks</dt><dd>{r.identifying_marks || '—'}</dd>
            <dt>{r.report_type === 'LOST' ? 'Lost at' : 'Found at'}</dt><dd>{r.location}</dd>
            <dt>Date</dt><dd>{r.event_date} <span className="muted">({r.days_since_event} days ago)</span></dd>
            {r.held_at && <><dt>Kept at</dt><dd>{r.held_at}</dd></>}
            {r.reward_amount > 0 && <><dt>Reward</dt><dd>₹{r.reward_amount}</dd></>}
            <dt>Reported by</dt><dd>{r.reporter_name}</dd>
            <dt>Tags</dt><dd>{d.tags.map((t) => <span key={t.name} className="tag">{t.name}</span>)}</dd>
          </dl>
        </div>
        <div className="card">
          <h2>Status history <small>written by triggers</small></h2>
          <ul className="feed">
            {d.history.map((h) => <li key={h.history_id}><span className="muted">{fmt(h.changed_at)}</span> · {h.old_status ? `${h.old_status} → ${h.new_status}` : `created as ${h.new_status}`}</li>)}
          </ul>
        </div>
      </div>

      <div className="card scroll">
        <h2>Stored matches <small>matches table · final = 0.7 × semantic (ChromaDB) + 0.3 × rule (fn_rule_score)</small></h2>
        {d.matches.length === 0 ? <p className="muted">No stored matches yet.</p> : (
          <table>
            <thead><tr><th>{r.report_type === 'LOST' ? 'Found item' : 'Lost item'}</th><th>Semantic</th><th>Rule</th><th>Final</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {d.matches.map((m) => (
                <tr key={m.match_id}>
                  <td>{r.report_type === 'LOST'
                    ? <><ReportLink id={m.found_report_id} title={m.found_title} /> <span className="muted small">by {m.finder}{m.held_at ? `, kept at ${m.held_at}` : ''}</span></>
                    : <><ReportLink id={m.lost_report_id} title={m.lost_title} /> <span className="muted small">owner {m.lost_owner}</span></>}</td>
                  <td><Score value={m.semantic_score} /></td><td><Score value={m.rule_score} /></td><td><Score value={m.final_score} /></td>
                  <td><Pill value={m.status} /></td>
                  <td className="actions">
                    {m.status === 'SUGGESTED' && (m.lost_owner_id === me?.user_id || isAdmin) && <>
                      <button className="primary" onClick={() => act(() => api(`/api/matches/${m.match_id}`, { method: 'PATCH', body: { action: 'confirm' } }), 'Match confirmed. Now submit a claim on the found item with proof of ownership.')}>That&apos;s mine</button>
                      <button onClick={() => act(() => api(`/api/matches/${m.match_id}`, { method: 'PATCH', body: { action: 'reject' } }), 'Suggestion dismissed.')}>Not mine</button>
                    </>}
                    {m.status === 'CONFIRMED' && r.report_type === 'LOST' && m.lost_owner_id === me?.user_id && <Link href={`/reports/${m.found_report_id}`}>Claim it ›</Link>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {r.status === 'OPEN' && (
        <div className="card scroll">
          <h2>Live vector search preview <small>top candidates from ChromaDB right now (not stored)</small></h2>
          {d.aiWarning && <div className="flash error">{d.aiWarning}</div>}
          {d.preview.length === 0 && !d.aiWarning && <p className="muted">No open candidates of the opposite type.</p>}
          {d.preview.length > 0 && (
            <table>
              <thead><tr><th>Candidate</th><th>Where / when</th><th>Semantic</th><th>Rule</th><th>Final</th></tr></thead>
              <tbody>
                {d.preview.map((c) => (
                  <tr key={`${c.lost_id}-${c.found_id}`}>
                    <td><ReportLink id={r.report_type === 'LOST' ? c.found_id : c.lost_id} title={c.other?.title} /></td>
                    <td className="small">{c.other?.location} · {c.other?.event_date}</td>
                    <td><Score value={c.semantic} /></td><td><Score value={c.rule} /></td><td><Score value={c.final} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {r.report_type === 'FOUND' && (
        <div className="card">
          <h2>Claims</h2>
          {d.claims.length === 0 && <p className="muted">No claims yet.</p>}
          <ul className="feed big">
            {d.claims.map((c) => (
              <li key={c.claim_id}>
                <Pill value={c.status} /> <b>{c.claimant_name}</b> <span className="muted small">{fmt(c.claimed_at)}</span>
                {c.proof_details && <div className="small">Proof: {c.proof_details}</div>}
                {c.review_note && <div className="small muted">Admin note: {c.review_note}</div>}
                {c.claimant_id === me?.user_id && c.status === 'PENDING' && (
                  <button className="small" onClick={() => act(() => api(`/api/claims/${c.claim_id}`, { method: 'DELETE' }), 'Claim withdrawn.')}>Withdraw my claim</button>
                )}
              </li>
            ))}
          </ul>
          {canClaim && (
            <form className="form" onSubmit={async (e) => {
              e.preventDefault();
              if (await act(() => api('/api/claims', { method: 'POST', body: { found_report_id: r.report_id, match_id: confirmedMatch?.match_id, proof_details: proof } }), 'Claim submitted. An admin will verify your proof.')) setProof('');
            }}>
              <label>This is mine. Proof of ownership (what only the owner would know)
                <textarea required minLength={10} rows={3} value={proof} onChange={(e) => setProof(e.target.value)} />
              </label>
              <button className="primary">Submit claim</button>
            </form>
          )}
        </div>
      )}
    </>
  );
}
