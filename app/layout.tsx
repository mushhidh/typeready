import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import Link from 'next/link';
import MobileNav from './mobile-nav';
import PwaUpdate from './pwa-update';
import { appPath } from '../lib/app-path';
import './styles.css';

export const metadata: Metadata = {
  icons: { icon: appPath('/pwa/favicon.png'), apple: appPath('/pwa/apple-touch-icon.png') },
  title: 'TypeReady',
  description: 'Aircraft technical study and exam preparation.',
};

export const viewport: Viewport = {
  themeColor: '#0f5c63',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="shell header-content">
            <Link className="brand" href="/">TypeReady</Link>
            <nav className="main-nav" aria-label="Main navigation">
              <Link href="/study">Study</Link>
              <Link href="/study/exam">Exam</Link>
              <Link href="/study/progress">Progress</Link>
              <Link href="/questions">Question bank</Link>
              <Link href="/study/documents">Manuals</Link>
              <Link href="/study/aircraft">Aircraft</Link>
              <Link href="/study/account">Account</Link>
            </nav>
          </div>
        </header>
        {process.env.NODE_ENV === 'production' && (
          <PwaUpdate workerUrl={appPath('/sw.js?release=' + encodeURIComponent(process.env.NEXT_PUBLIC_TYPEREADY_RELEASE ?? 'v1'))} />
        )}
        {children}
        <MobileNav />
      </body>
    </html>
  );
}
