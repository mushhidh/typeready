import type { MetadataRoute } from 'next';
import { appPath } from '../lib/app-path';

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: appPath('/'),
    name: 'TypeReady',
    short_name: 'TypeReady',
    description: 'Aircraft technical study and exam preparation.',
    start_url: appPath('/'),
    scope: appPath('/'),
    display: 'standalone',
    background_color: '#f7f7f5',
    theme_color: '#0f5c63',
    icons: [
      { src: appPath('/pwa/icon-192.png'), sizes: '192x192', type: 'image/png' },
      { src: appPath('/pwa/icon-512.png'), sizes: '512x512', type: 'image/png' },
      { src: appPath('/pwa/icon-maskable.png'), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
