'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api, Flash } from '@/components/ui';

export default function RegisterPage() {
  const router = useRouter();
  const [depts, setDepts] = useState([]);
  const [f, setF] = useState({ full_name: '', email: '', phone: '', password: '', confirm: '', department_id: '' });
  const [msg, setMsg] = useState(null);

  useEffect(() => { api('/api/auth/register').then((d) => setDepts(d.departments)).catch(() => {}); }, []);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    if (f.password !== f.confirm) return setMsg({ type: 'error', text: 'Passwords do not match' });
    try {
      await api('/api/auth/register', { method: 'POST', body: f });
      setMsg({ type: 'success', text: 'Account created. You can sign in now.' });
      setTimeout(() => router.push('/login'), 1200);
    } catch (err) {
      setMsg({ type: 'error', text: err.message });
    }
  }

  return (
    <div className="auth">
      <form className="card form" onSubmit={submit}>
        <h1>Create account</h1>
        <Flash msg={msg} />
        <label>Full name<input required minLength={3} value={f.full_name} onChange={set('full_name')} /></label>
        <label>College e-mail<input type="email" required value={f.email} onChange={set('email')} /></label>
        <div className="row">
          <label>Phone<input value={f.phone} onChange={set('phone')} placeholder="10-15 digits" /></label>
          <label>Department
            <select value={f.department_id} onChange={set('department_id')}>
              <option value="">—</option>
              {depts.map((d) => <option key={d.department_id} value={d.department_id}>{d.name}</option>)}
            </select>
          </label>
        </div>
        <label>Password<input type="password" required value={f.password} onChange={set('password')} /></label>
        <label>Confirm password<input type="password" required value={f.confirm} onChange={set('confirm')} /></label>
        <p className="small muted">At least 8 characters with a letter, a number and a symbol. Stored only as a bcrypt hash.</p>
        <button className="primary">Register</button>
        <p className="small"><Link href="/login">Back to sign in</Link></p>
      </form>
    </div>
  );
}
