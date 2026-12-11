const vpnPreview = process.env.TYPEREADY_VPN_PREVIEW === '1';
const basePath = vpnPreview ? '/typeready' : '';

export function appPath(path: string) {
  return basePath + path;
}

export const secureCookies = process.env.NODE_ENV === 'production' && !vpnPreview;
