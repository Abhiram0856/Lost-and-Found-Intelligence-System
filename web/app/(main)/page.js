'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api, Pill, Loading, ReportLink, fmt } from '@/components/ui';

function Bars({ rows, label, lost, found }) {
  const max = Math.max(1, ...rows.map((r) => Number(r[lost]) + Number(r[found])));
  return (
    <div className="bars">
      <div className="legend"><span><i style={{ background: '#ef8f89' }} />Lost</span><span><i style={{ background: '#74c9a0' }} />Found</span></div>
      {rows.map((r, i) => (
        <div className="row" key={i}>
          <span>{r[label]}</span>
          <span className="track">
            <span className="seg-lost" style={{ width: `${(100 * r[lost]) / max}%` }} title={`${r[lost]} lost`} />
            <span className="seg-found" style={{ width: `${(100 * r[found]) / max}%` }} title={`${r[found]} found`} />
          </span>
          <span className="right">{Number(r[lost]) + Number(r[found])}</span>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [err, setErr] = useState(null);
  useEffect(() => { api('/api/dashboard').then(setD).catch((e) => setErr(e.message)); }, []);
  if (err) return <div className="flash error">{err}</div>;
  if (!d) return <Loading />;
  const t = d.totals;

  // pivot monthly_trends rows (month, type) into one row per month
  const months = {};
  for (const r of d.trends) {
    months[r.label] ??= { label: r.label, lost: 0, found: 0 };
    months[r.label][r.report_type === 'LOST' ? 'lost' : 'found'] = r.reports;
  }

  return (
    <>
      <h1>Dashboard <small>live from MySQL views</small></h1>
      <div className="stats">
        <div className="stat"><b>{t.lost}</b>Lost reports</div>
        <div className="stat"><b>{t.found}</b>Found reports</div>
        <div className="stat"><b>{t.open_reports}</b>Open / matched</div>
        <div className="stat"><b>{t.recovered}</b>Items returned</div>
        <div className="stat"><b>{t.recovery_rate ?? 0}%</b>Recovery rate</div>
        <div className="stat"><b>{t.suggestions}</b>AI match suggestions</div>
        <div className="stat"><b>{t.pending_claims}</b>Claims to review</div>
      </div>
      <div className="card">
        <b>Your activity:</b> {d.mine.my_open} open report(s) ·{' '}
        <Link href="/reports?mine=1">view mine</Link> · {d.mine.my_suggestions} match suggestion(s) waiting for you ·{' '}
        {d.mine.my_pending_claims} pending claim(s)
      </div>
      <div className="grid2 even">
        <div className="card">
          <h2>Reports by category <small>v_category_stats</small></h2>
          <Bars rows={d.categories} label="category" lost="lost_count" found="found_count" />
        </div>
        <div className="card">
          <h2>Monthly trend <small>monthly_trends summary table</small></h2>
          <Bars rows={Object.values(months)} label="label" lost="lost" found="found" />
        </div>
      </div>
      <div className="grid2">
        <div className="card">
          <h2>Latest reports</h2>
          <table>
            <thead><tr><th>#</th><th>Item</th><th>Type</th><th>Status</th><th>Where</th><th>Date</th></tr></thead>
            <tbody>
              {d.recent.map((r) => (
                <tr key={r.report_id}>
                  <td>{r.report_id}</td><td><ReportLink id={r.report_id} title={r.title} /></td>
                  <td><Pill value={r.report_type} kind="type" /></td><td><Pill value={r.status} /></td>
                  <td>{r.location}</td><td>{r.event_date}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div>
          <div className="card">
            <h2>Hotspots <small>RANK() window function</small></h2>
            <table>
              <thead><tr><th>Rank</th><th>Place</th><th>Lost</th><th>Found</th></tr></thead>
              <tbody>
                {d.hotspots.map((h) => (
                  <tr key={h.location_id}><td>{h.hotspot_rank}</td><td>{h.building} – {h.area}</td><td>{h.lost_here}</td><td>{h.found_here}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="card">
            <h2>Popular searches</h2>
            <ul className="feed">
              {d.popular.map((p) => <li key={p.term}><Link href={`/search?q=${encodeURIComponent(p.term)}`}>{p.term}</Link> <span className="muted">×{p.times}</span></li>)}
            </ul>
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Recent activity <small>v_recent_activity (UNION of audit trail and claims)</small></h2>
        <ul className="feed">
          {d.activity.map((a, i) => <li key={i}><span className="muted">{fmt(a.at)}</span> · {a.text}</li>)}
        </ul>
      </div>
    </>
  );
}
