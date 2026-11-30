'use client';
import Link from 'next/link';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, Pill, Loading, ReportLink } from '@/components/ui';

function Reports() {
  const router = useRouter();
  const sp = useSearchParams();
  const [lk, setLk] = useState({ categories: [], locations: [] });
  const [data, setData] = useState(null);
  const [err, setErr] = useState(null);
  const [q, setQ] = useState(sp.get('q') || '');

  useEffect(() => { api('/api/lookups').then(setLk).catch(() => {}); }, []);
  useEffect(() => {
    setData(null);
    api('/api/reports?' + sp.toString()).then(setData).catch((e) => setErr(e.message));
  }, [sp]);

  function setParam(k, v) {
    const p = new URLSearchParams(sp.toString());
    if (v) p.set(k, v); else p.delete(k);
    if (k !== 'page') p.delete('page');
    router.push('/reports?' + p.toString());
  }

  const sel = (k, options, all) => (
    <select value={sp.get(k) || ''} onChange={(e) => setParam(k, e.target.value)}>
      <option value="">{all}</option>
      {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );

  return (
    <>
      <div className="split">
        <h1>Reports {data && <small>{data.total} found</small>}</h1>
        <span className="actions">
          <Link href="/reports/new?type=LOST"><button className="primary">+ Report lost</button></Link>
          <Link href="/reports/new?type=FOUND"><button>+ Report found</button></Link>
        </span>
      </div>
      <form className="filters" onSubmit={(e) => { e.preventDefault(); setParam('q', q.trim()); }}>
        {sel('type', [['LOST', 'Lost'], ['FOUND', 'Found']], 'All types')}
        {sel('status', ['OPEN', 'MATCHED', 'CLAIMED', 'CLOSED', 'EXPIRED'].map((s) => [s, s]), 'Any status')}
        {sel('category', lk.categories.map((c) => [c.category_id, c.path]), 'All categories')}
        {sel('location', lk.locations.map((l) => [l.location_id, l.name]), 'All locations')}
        {sel('sort', [['newest', 'Newest first'], ['oldest', 'Oldest first'], ['event', 'By event date'], ['title', 'By title']], 'Sort: newest')}
        <label className="small"><input type="checkbox" checked={sp.get('mine') === '1'} onChange={(e) => setParam('mine', e.target.checked ? '1' : '')} /> only mine</label>
        <input placeholder="Keyword (FULLTEXT)" value={q} onChange={(e) => setQ(e.target.value)} />
        <button>Filter</button>
        {sp.toString() && <button type="button" onClick={() => { setQ(''); router.push('/reports'); }}>Clear</button>}
      </form>
      {err && <div className="flash error">{err}</div>}
      {!data ? <Loading /> : (
        <div className="card scroll">
          <table>
            <thead><tr><th>#</th><th>Item</th><th>Type</th><th>Status</th><th>Category</th><th>Location</th><th>Date</th><th>Reporter</th><th>Age</th></tr></thead>
            <tbody>
              {data.rows.map((r) => (
                <tr key={r.report_id}>
                  <td>{r.report_id}</td>
                  <td><ReportLink id={r.report_id} title={r.title} />{r.reward_amount > 0 && <span className="tag">₹{r.reward_amount} reward</span>}</td>
                  <td><Pill value={r.report_type} kind="type" /></td>
                  <td><Pill value={r.status} /></td>
                  <td>{r.category_path}</td><td>{r.location}</td><td>{r.event_date}</td>
                  <td>{r.reporter_name}</td><td>{r.days_since_event} d</td>
                </tr>
              ))}
              {!data.rows.length && <tr><td colSpan={9} className="muted">No reports match these filters.</td></tr>}
            </tbody>
          </table>
          <div className="pager">
            <button disabled={data.page <= 1} onClick={() => setParam('page', data.page - 1)}>‹ Prev</button>
            <span className="small">Page {data.page} of {data.pages}</span>
            <button disabled={data.page >= data.pages} onClick={() => setParam('page', data.page + 1)}>Next ›</button>
          </div>
        </div>
      )}
    </>
  );
}

export default function Page() { return <Suspense><Reports /></Suspense>; }
