'use client';
import Link from 'next/link';
import { Suspense, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { api, Flash } from '@/components/ui';

const DEMO = [
  ['Admin', 'lakshmi.admin@college.edu', 'Admin@123'],
  ['Staff', 'anitha.cse@college.edu', 'Staff@123'],
  ['Student (Arjun)', 'arjun.v@student.college.edu', 'Student@123'],
  ['Student (Karthik)', 'karthik.r@student.college.edu', 'Student@123'],
];

function LoginForm() {
  const router = useRouter();
  const next = useSearchParams().get('next') || '/';
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [msg, setMsg] = useState(null);
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      await api('/api/auth/login', { method: 'POST', body: { email, password } });
      router.push(next.startsWith('/') ? next : '/');
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
      setBusy(false);
    }
  }

  return (
    <div className="auth">
      <form className="card form" onSubmit={submit}>
        <h1>Lost&amp;Found Intelligence</h1>
        <p className="muted">Sign in to report, match and claim lost items.</p>
        <Flash msg={msg} />
        <label>E-mail<input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></label>
        <label>Password<input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} /></label>
        <button className="primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="small">No account? <Link href="/register">Register as a student</Link></p>
        <div className="demo-logins">
          Demo accounts (fill the form):<br />
          {DEMO.map(([label, e, p]) => (
            <button type="button" key={e} onClick={() => { setEmail(e); setPassword(p); }}>{label}</button>
          ))}
        </div>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return <Suspense><LoginForm /></Suspense>;
}
