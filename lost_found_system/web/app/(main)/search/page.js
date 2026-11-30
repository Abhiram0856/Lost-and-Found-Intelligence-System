'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, Pill, Score, Loading, ReportLink } from '@/components/ui';

function Results({ title, sub, rows, scoreKey, empty }) {
  return (
    <div className="card scroll">
      <h2>{title} <small>{sub}</small></h2>
      {rows.length === 0 ? <p className="muted">{empty}</p> : (
        <table>
          <thead><tr><th>Item</th><th>Status</th><th>Where</th><th>Score</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.report_id}>
                <td><ReportLink id={r.report_id} title={r.title} /><div className="small muted">{r.category} · {r.event_date}</div></td>
                <td><Pill value={r.status} /></td><td className="small">{r.location}</td>
                <td>{scoreKey === 'similarity' ? <Score value={r.similarity} /> : <code>{r.score}</code>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

function Search() {
  const router = useRouter();
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get('q') || '');
  const [type, setType] = useState(sp.get('type') || 'FOUND');
  const [res, setRes] = useState(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);

  useEffect(() => {
    const qq = sp.get('q');
    if (!qq) return;
    setBusy(true);
    api(`/api/search?q=${encodeURIComponent(qq)}&type=${sp.get('type') || 'FOUND'}`)
      .then((r) => { setRes(r); setErr(null); }).catch((e) => setErr(e.message)).finally(() => setBusy(false));
  }, [sp]);

  return (
    <>
      <h1>Smart Search <small>keywords (MySQL FULLTEXT) vs meaning (ChromaDB vectors)</small></h1>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); router.push(`/search?q=${encodeURIComponent(q.trim())}&type=${type}`); }}>
        <input style={{ flex: 1, minWidth: 260 }} required placeholder='Try "lost earphones" or "my timepiece"' value={q} onChange={(e) => setQ(e.target.value)} />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="FOUND">in FOUND items</option><option value="LOST">in LOST items</option>
        </select>
        <button className="primary">Search</button>
      </form>
      {err && <div className="flash error">{err}</div>}
      {busy && <Loading />}
      {res && !busy && <>
        {res.aiWarning && <div className="flash error">{res.aiWarning}</div>}
        <div className="grid2 even">
          <Results title="Keyword search" sub="MATCH … AGAINST on the FULLTEXT index" rows={res.keyword} scoreKey="score" empty="No keyword matches: none of the words appear in any item." />
          <Results title="Semantic search" sub="cosine similarity of 384-d embeddings (HNSW)" rows={res.semantic} scoreKey="similarity" empty="No results." />
        </div>
      </>}
    </>
  );
}

export default function Page() { return <Suspense><Search /></Suspense>; }
