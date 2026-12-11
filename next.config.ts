import type { NextConfig } from 'next';

const mobile = process.env.TYPEREADY_VPN_PREVIEW === '1';
const config: NextConfig = mobile ? { basePath: '/typeready', distDir: '.next-mobile' } : {};

config.experimental = { serverActions: { bodySizeLimit: '22mb' } };

config.headers = async () => [
  {
    source: '/sw.js',
    headers: [
      { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
      { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
      { key: 'X-Content-Type-Options', value: 'nosniff' },
    ],
  },
];

export default config;
