'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api } from './ui';

export default function Nav() {
  const [me, setMe] = useState(null);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    api('/api/auth/me').then((d) => setMe(d.user)).catch(() => {});
  }, [pathname]);

  async function logout() {
    await api('/api/auth/logout', { method: 'POST' });
    router.push('/login');
  }

  const links = [
    ['/', 'Dashboard'],
    ['/reports', 'Reports'],
    ['/reports/new?type=LOST', 'Report Lost'],
    ['/reports/new?type=FOUND', 'Report Found'],
    ['/search', 'Smart Search'],
    ['/claims', 'Claims'],
  ];
  if (me && me.role !== 'STUDENT') links.push(['/database', 'Database']);
  if (me && me.role === 'ADMIN') links.push(['/admin/users', 'Users']);

  const active = (href) => {
    const base = href.split('?')[0];
    return base === '/' ? pathname === '/' : pathname === base;
  };

  return (
    <header className="topbar">
      <Link className="brand" href="/">Lost&amp;Found <span>Intelligence</span></Link>
      <nav>
        {links.map(([href, label]) => (
          <Link key={href} href={href} className={active(href) ? 'active' : ''}>{label}</Link>
        ))}
        <Link href="/notifications" className={active('/notifications') ? 'active' : ''}>
          🔔{me?.unread > 0 && <span className="badge">{me.unread}</span>}
        </Link>
      </nav>
      {me && (
        <div className="who">
          <Link href="/profile"><b>{me.full_name}</b></Link>
          <span className="role">{me.role}</span>
          <button className="link" onClick={logout}>Log out</button>
        </div>
      )}
    </header>
  );
}
