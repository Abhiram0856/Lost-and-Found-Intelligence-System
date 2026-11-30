'use client';
import { useEffect, useState } from 'react';
import { api, Flash, Loading } from '@/components/ui';

export default function DatabasePage() {
  const [d, setD] = useState(null);
  const [me, setMe] = useState(null);
  const [sel, setSel] = useState(null);
  const [result, setResult] = useState(null);
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = () => api('/api/db/overview').then(setD).catch((e) => setMsg({ type: 'error', text: e.message }));
  useEffect(() => { api('/api/auth/me').then((x) => setMe(x.user)); load(); }, []);

  async function runQuery(i) {
    setSel(i);
    setResult(null);
    try { setResult(await api(`/api/db/query?i=${i}`)); } catch (e) { setResult({ error: e.message }); }
  }

  async function maintenance(action) {
    setBusy(true);
    setMsg(null);
    try { const r = await api('/api/admin/maintenance', { method: 'POST', body: { action, days: 60 } }); setMsg({ type: 'success', text: r.message }); load(); }
    catch (e) { setMsg({ type: 'error', text: e.message }); }
    setBusy(false);
  }

  if (!d) return <><Flash msg={msg} /><Loading /></>;
  const kinds = {};
  for (const o of d.objects) (kinds[o.kind] ??= []).push(o.name);

  return (
    <>
      <h1>Database <small>both databases, live</small></h1>
      <Flash msg={msg} />
      <div className="grid2 even">
        <div className="card">
          <h2>MySQL 8 · tables <small>exact COUNT(*)</small></h2>
          <table><tbody>{d.counts.map((c) => <tr key={c.table_name}><td><code>{c.table_name}</code></td><td className="right">{c.row_count}</td></tr>)}</tbody></table>
          <h2 style={{ marginTop: 14 }}>Constraints</h2>
          <p className="small">{d.constraints.map((c) => `${c.kind}: ${c.n}`).join(' · ')}</p>
          {Object.entries(kinds).map(([k, names]) => (
            <details key={k}><summary>{k.toLowerCase()}s ({names.length})</summary><p className="small">{names.map((n) => <code key={n} style={{ marginRight: 4 }}>{n}</code>)}</p></details>
          ))}
          <p className="small muted">Triggers (16) are listed in database/02_functions_triggers.sql; the app account has no TRIGGER privilege, so it cannot read their definitions.</p>
        </div>
        <div className="card">
          <h2>ChromaDB · vector database</h2>
          {d.aiWarning && <div className="flash error">{d.aiWarning}</div>}
          {d.vector && (
            <dl>
              <dt>Collection</dt><dd><code>{d.vector.collection}</code></dd>
              <dt>Vectors</dt><dd>{d.vector.vectors}</dd>
              <dt>Model</dt><dd>{d.vector.model} ({d.vector.dimensions} dimensions)</dd>
              <dt>Index / metric</dt><dd>{d.vector.index} · {d.vector.metric}</dd>
              <dt>Hybrid score</dt><dd>{d.vector.weights.semantic} × semantic + {d.vector.weights.rule} × rule, stored if ≥ {d.vector.threshold}</dd>
            </dl>
          )}
          <h2 style={{ marginTop: 14 }}>Stored records <small>document + metadata + embedding</small></h2>
          {d.vectorSample.map((v) => (
            <div key={v.id} className="small" style={{ borderTop: '1px dashed var(--line)', padding: '6px 0' }}>
              <b>id {v.id}</b> <code>{JSON.stringify(v.metadata)}</code>
              <div>{v.document.slice(0, 140)}…</div>
              <div className="emb">[{v.embedding_head.join(', ')}, … {v.dimensions - 8} more]</div>
            </div>
          ))}
        </div>
      </div>

      {me?.role === 'ADMIN' && (
        <div className="card">
          <h2>Maintenance <small>stored procedures + vector index</small></h2>
          <span className="actions">
            <button disabled={busy} onClick={() => maintenance('expire')}>CALL sp_expire_stale_reports(60, @n)</button>
            <button disabled={busy} onClick={() => maintenance('refresh')}>CALL sp_refresh_monthly_trends()</button>
            <button disabled={busy} onClick={() => maintenance('reindex')}>Rebuild ChromaDB index from MySQL</button>
          </span>
        </div>
      )}

      <div className="grid2">
        <div className="card scroll">
          <h2>{sel === null ? 'Pick a query' : d.queries[sel].title}</h2>
          {sel !== null && <pre>{d.queries[sel].sql}</pre>}
          {result?.error && <div className="flash error">{result.error}</div>}
          {result?.rows && <>
            <p className="small muted">{result.rows.length} row(s) in {result.ms} ms</p>
            <table>
              <thead><tr>{result.columns.map((c) => <th key={c}>{c}</th>)}</tr></thead>
              <tbody>{result.rows.slice(0, 50).map((row, i) => <tr key={i}>{result.columns.map((c) => <td key={c}>{row[c] === null ? <span className="muted">NULL</span> : String(row[c])}</td>)}</tr>)}</tbody>
            </table>
          </>}
        </div>
        <div className="card">
          <h2>Showcase queries <small>from 05_queries.sql</small></h2>
          <ol className="qlist" start={1}>
            {d.queries.map((q) => (
              <li key={q.index} className={sel === q.index ? 'active' : ''}>
                <a href="#" onClick={(e) => { e.preventDefault(); runQuery(q.index); }}>{q.title.replace(/^\d+\.\s*/, '')}</a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </>
  );
}
