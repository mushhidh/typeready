'use client';

import { BookOpen, Brain, ChartNoAxesCombined, ClipboardList, House } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const navigation = [
  { label: 'Home', href: '/study/readiness', icon: House },
  { label: 'Systems', href: '/study/systems', icon: BookOpen },
  { label: 'Revision', href: '/study/revision', icon: Brain },
  { label: 'Exam', href: '/study/exam', icon: ClipboardList },
  { label: 'Progress', href: '/study/progress', icon: ChartNoAxesCombined },
];

export default function MobileNav() {
  const path = usePathname();
  const active = navigation.find((item) =>
    (path === item.href || path.startsWith(`${item.href}/`)))?.href
    ?? (path === '/' ? '/study/readiness' : '/study/systems');

  return (
    <nav className="mobile-nav" aria-label="Mobile navigation">
      {navigation.map(({ label, href, icon: Icon }) => (
        <Link key={href} href={href} aria-current={active === href ? 'page' : undefined}>
          <Icon aria-hidden="true" size={21} strokeWidth={1.85} />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
