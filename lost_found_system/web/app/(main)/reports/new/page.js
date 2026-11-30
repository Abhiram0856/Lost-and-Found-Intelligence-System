'use client';
import { Suspense, useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, Flash } from '@/components/ui';

function NewReport() {
  const router = useRouter();
  const type = useSearchParams().get('type') === 'FOUND' ? 'FOUND' : 'LOST';
  const today = new Date().toISOString().slice(0, 10);
  const [lk, setLk] = useState({ categories: [], locations: [] });
  const [f, setF] = useState({ event_date: today });
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api('/api/lookups').then(setLk).catch((e) => setMsg({ type: 'error', text: e.message })); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const r = await api('/api/reports', { method: 'POST', body: { ...f, report_type: type } });
      const note = r.warning ? ` (${r.warning})` : ` The AI matcher stored ${r.matches_stored} possible match(es).`;
      sessionStorage.setItem('flash', `Report #${r.report_id} created.${note}`);
      router.push(`/reports/${r.report_id}`);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
      setBusy(false);
    }
  }

  return (
    <>
      <h1>Report a {type.toLowerCase()} item</h1>
      <p className="muted">
        Describe it in your own words: the description is embedded into the vector database and compared by meaning with
        every {type === 'LOST' ? 'found' : 'lost'} item.
      </p>
      <Flash msg={msg} />
      <form className="card form" onSubmit={submit}>
        <div className="row">
          <label>Title *<input required minLength={3} maxLength={100} value={f.title || ''} onChange={set('title')} placeholder="e.g. Black OnePlus phone" /></label>
          <label>Category *
            <select required value={f.category_id || ''} onChange={set('category_id')}>
              <option value="">Choose…</option>
              {lk.categories.map((c) => <option key={c.category_id} value={c.category_id}>{c.path}</option>)}
            </select>
          </label>
        </div>
        <label>Description * (min 10 characters)
          <textarea required minLength={10} maxLength={2000} rows={4} value={f.description || ''} onChange={set('description')} />
        </label>
        <div className="row">
          <label>Colour<input maxLength={40} value={f.color || ''} onChange={set('color')} /></label>
          <label>Brand<input maxLength={50} value={f.brand || ''} onChange={set('brand')} /></label>
          <label>Identifying marks<input maxLength={1000} value={f.identifying_marks || ''} onChange={set('identifying_marks')} /></label>
        </div>
        <div className="row">
          <label>{type === 'LOST' ? 'Where did you lose it?' : 'Where did you find it?'} *
            <select required value={f.location_id || ''} onChange={set('location_id')}>
              <option value="">Choose…</option>
              {lk.locations.map((l) => <option key={l.location_id} value={l.location_id}>{l.name}</option>)}
            </select>
          </label>
          <label>Date *<input type="date" required max={today} value={f.event_date} onChange={set('event_date')} /></label>
          {type === 'LOST' ? (
            <label>Reward (₹)<input type="number" min={0} max={100000} value={f.reward_amount || ''} onChange={set('reward_amount')} /></label>
          ) : (
            <label>Handed in at (collection point) *
              <select required value={f.held_at_location_id || ''} onChange={set('held_at_location_id')}>
                <option value="">Choose…</option>
                {lk.locations.filter((l) => l.is_collection_point).map((l) => <option key={l.location_id} value={l.location_id}>{l.name}</option>)}
              </select>
            </label>
          )}
        </div>
        <label>Tags (comma separated)<input value={f.tags || ''} onChange={set('tags')} placeholder="phone, android" /></label>
        <button className="primary" disabled={busy}>{busy ? 'Saving and matching…' : 'Submit report'}</button>
      </form>
    </>
  );
}

export default function Page() { return <Suspense><NewReport /></Suspense>; }
