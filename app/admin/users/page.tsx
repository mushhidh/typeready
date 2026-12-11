import Link from 'next/link';
import { notFound } from 'next/navigation';
import type { Prisma } from '../../../generated/prisma/client';
import { database } from '../../../lib/database';
import { signedInLearner } from '../../../lib/study-learner';
import UserControls from './user-controls';

type Filters = { q?: string; filter?: string; page?: string };
const pageSize = 25;

export default async function Users({ searchParams }: { searchParams: Promise<Filters> }) {
  const admin = await signedInLearner();
  if (!admin?.is_admin) notFound();
  const params = await searchParams;
  const q = typeof params.q === 'string' ? params.q.trim().slice(0, 254) : '';
  const filter = typeof params.filter === 'string' ? params.filter : '';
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
  const total = await db.learners.count({ where });
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(pages, Math.max(1, Number.parseInt(params.page ?? '1', 10) || 1));
  const users = await db.learners.findMany({
    where, orderBy: [{ display_name: 'asc' }, { id: 'asc' }], take: pageSize, skip: (page - 1) * pageSize,
    select: { id: true, display_name: true, email: true, is_admin: true, is_suspended: true,
      _count: { select: { learner_logins: { where: { expires_at: { gt: new Date() } } } } },
    },
  });
  const href = (number: number) => '/admin/users?' + new URLSearchParams({ q, filter, page: String(number) });
  return <main className="shell bank">
    <Link href="/study/account">← Administration</Link>
    <h1>Registered Users</h1>
    <form key={JSON.stringify([q, filter])} className="panel field-stack user-search" method="get">
      <label>Search by name or email<input type="search" name="q" defaultValue={q} maxLength={254} /></label>
      <label>Show<select name="filter" defaultValue={filter}>
        <option value="">All users</option><option value="admins">Admins</option>
        <option value="active">Active</option><option value="suspended">Suspended</option>
      </select></label>
      <button className="button">Search</button>
      <Link href="/admin/users">Clear</Link>
    </form>
    <p>{total === 0 ? 'No matching users.' : total + (total === 1 ? ' user' : ' users')}</p>
    {users.map(user => <article className="panel field-stack user-record" key={String(user.id)}>
      <div>
        <h2>{user.display_name}{user.id === admin.id && ' (you)'}</h2>
        <p>{user.email}</p>
      </div>
      <p><strong>{user.is_admin ? 'Admin' : 'Learner'}</strong> · {user.is_suspended ? 'Suspended' : 'Active'} · {user._count.learner_logins} active {user._count.learner_logins === 1 ? 'session' : 'sessions'}</p>
      {user.id !== admin.id && <UserControls id={String(user.id)} email={user.email} admin={user.is_admin} suspended={user.is_suspended} />}
    </article>)}
    {pages > 1 && <nav className="pagination" aria-label="User pages">
      {page > 1 && <Link href={href(page - 1)}>Previous</Link>}
      <span>Page {page} of {pages}</span>
      {page < pages && <Link href={href(page + 1)}>Next</Link>}
    </nav>}
  </main>;
}
