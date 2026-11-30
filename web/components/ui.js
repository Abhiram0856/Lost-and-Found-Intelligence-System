'use client';
// Shared client-side helpers: API calls and small display components.
import Link from 'next/link';

export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
    cache: 'no-store',
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== 'undefined' && !path.startsWith('/api/auth/login')) {
    window.location.href = '/login';
  }
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

export function Pill({ value, kind }) {
  if (!value) return null;
  const cls = kind === 'type' ? `t-${value.toLowerCase()}` : `s-${value.toLowerCase()}`;
  return <span className={`pill ${cls}`}>{value}</span>;
}

export function Score({ value }) {
  const pct = Math.round(Number(value) * 100);
  return (
    <span className="score" title={String(value)}>
      <span className="bar" style={{ width: `${pct}%` }} />
      <em>{pct}%</em>
    </span>
  );
}

export function Flash({ msg }) {
  if (!msg) return null;
  return <div className={`flash ${msg.type || ''}`}>{msg.text}</div>;
}

export function ReportLink({ id, title }) {
  return <Link href={`/reports/${id}`}>{title ?? `#${id}`}</Link>;
}

export function fmt(dt) {
  if (!dt) return '';
  return String(dt).replace('T', ' ').slice(0, 16);
}

export function Loading() {
  return <p className="muted">Loading…</p>;
}
