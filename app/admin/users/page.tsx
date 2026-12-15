import Link from 'next/link';
import { Activity, ArrowLeft, ArrowUpDown, BookOpen, Search, Shield, UsersRound } from 'lucide-react';
import { notFound } from 'next/navigation';
import type { Prisma } from '../../../generated/prisma/client';
import { database } from '../../../lib/database';
import { signedInLearner } from '../../../lib/study-learner';
import { appPath } from '../../../lib/app-path';
import UserControls, { UserSort } from './user-controls';
import './users.css';

type Filters = { q?: string; filter?: string; page?: string; sort?: string };
const pageSize = 25;

export default async function Users({ searchParams }: { searchParams: Promise<Filters> }) {
  const admin = await signedInLearner();
  if (!admin?.is_admin) notFound();
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 254) : '';
  const filter = ['admins', 'active', 'suspended'].includes(params.filter ?? '') ? params.filter! : '';
  const sort = params.sort === 'desc' ? 'desc' : 'asc';
  const search = q.replace(/[\\%_]/g, '\\$&');
  const where: Prisma.learnersWhereInput = { password_hash: { not: null } };
  if (filter === 'admins') where.is_admin = true;
  if (filter === 'active') where.is_suspended = false;
  if (filter === 'suspended') where.is_suspended = true;
  if (search) where.OR = [
    { display_name: { contains: search, mode: 'insensitive' } },
    { email: { contains: search, mode: 'insensitive' } },
  ];
  const db = database();
  const registered = { password_hash: { not: null } };
  const now = new Date();
  const [total, registeredCount, adminCount, activeSessions] = await Promise.all([
    db.learners.count({ where }),
    db.learners.count({ where: registered }),
    db.learners.count({ where: { ...registered, is_admin: true } }),
    db.learner_logins.count({ where: { expires_at: { gt: now }, learners: { ...registered, is_suspended: false } } }),
  ]);
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1));
  const users = await db.learners.findMany({
    where, orderBy: [{ display_name: sort }, { id: 'asc' }], take: pageSize, skip: (page - 1) * pageSize,
    select: { id: true, display_name: true, email: true, is_admin: true, is_suspended: true,
      _count: { select: { learner_logins: { where: { expires_at: { gt: now } } } } },
    },
  });
  const href = (number: number) => '/admin/users?' + new URLSearchParams({ q, filter, sort, page: String(number) });
  return <main className="shell bank registered-users">
    <header className="users-header">
      <img src={appPath('/aircraft/dashboard-atr.webp')} alt="" width={244} height={102} />
      <svg viewBox="0 0 400 70" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="users-wave"><stop stopColor="#67c9e8" stopOpacity="0" /><stop offset=".5" stopColor="#67c9e8" /><stop offset="1" stopColor="#6bc36b" /></linearGradient></defs>
        <path fill="url(#users-wave)" d="M0 42C153 100 265-8 400 2V28C262 7 158 111 0 42Z" />
      </svg>
      <Link href="/study/account"><ArrowLeft size={17} aria-hidden />Administration</Link>
      <h1>Registered Users</h1>
      <p>Manage platform users and access</p>
    </header>
    <form key={JSON.stringify([q, filter, sort])} id="users-filter" className="users-filter" method="get">
      <label className="users-search-input"><Search size={20} aria-hidden /><input aria-label="Search by name or email" placeholder="Search by name or email" type="search" name="q" defaultValue={q} maxLength={254} /></label>
      <label>Show<select name="filter" defaultValue={filter}>
        <option value="">All users</option><option value="admins">Admins</option>
        <option value="active">Active</option><option value="suspended">Suspended</option>
      </select></label>
      <button className="button"><Search size={18} aria-hidden />Search</button>
      <Link href="/admin/users">Clear</Link>
    </form>
    <div className="users-metrics">
      <div><UsersRound size={23} aria-hidden /><strong>{registeredCount}</strong><span>Total users</span></div>
      <div><Shield size={23} aria-hidden /><strong>{adminCount}</strong><span>Admins</span></div>
      <div><Activity size={23} aria-hidden /><strong>{activeSessions}</strong><span>Active sessions</span></div>
    </div>
    <div className="users-results">
      <h2>Users ({total})</h2>
      <label><ArrowUpDown size={17} aria-hidden /><UserSort key={sort} sort={sort} /></label>
    </div>
    {!total && <p>No matching users.</p>}
    {users.map(user => <article className="user-record" data-admin={user.is_admin} key={String(user.id)}>
      <div className="user-identity">
        <span className="user-initials" aria-hidden="true">{user.display_name.trim().split(/\s+/).slice(0, 2).map(word => Array.from(word)[0]).join('').toUpperCase() || '?'}</span>
        <div>
          <h3>{user.display_name}{user.id === admin.id && ' (you)'}</h3>
          <p>{user.email}</p>
          <p className="user-status" data-suspended={user.is_suspended}>{user.is_suspended ? 'Suspended' : 'Active'} · {user._count.learner_logins} active {user._count.learner_logins === 1 ? 'session' : 'sessions'}</p>
        </div>
        <span className="user-role">{user.is_admin ? <Shield size={16} aria-hidden /> : <BookOpen size={16} aria-hidden />}{user.is_admin ? 'Admin' : 'Learner'}</span>
      </div>
      {user.id !== admin.id && <UserControls id={String(user.id)} email={user.email} admin={user.is_admin} suspended={user.is_suspended} />}
    </article>)}
    {pages > 1 && <nav className="pagination" aria-label="User pages">
      {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
      <span>Page {page} of {pages}</span>
      {page < pages && <Link href={href(page + 1)}>Next</Link>}
    </nav>}
  </main>;
}
