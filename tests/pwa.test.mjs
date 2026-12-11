import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');

function worker(scope) {
  const listeners = new Map();
  const offlineUrl = new URL('pwa/offline.html', scope).href;
  const iconUrl = new URL('pwa/icon-192.png', scope).href;
  const prefix = 'typeready-shell:' + scope + ':';
  const cacheEntries = new Map();
  const deleted = [];
  const workerState = { claimed: false, skipped: false, online: true };
  const cacheKeys = ['unrelated-cache', prefix + 'old', prefix + 'test'];
  runInNewContext(source, {
    URL, Request, Response,
    fetch: async () => {
      if (!workerState.online) throw new TypeError('Offline');
      return new Response('Network response');
    },
    caches: {
      open: async (key) => {
        assert.equal(key, prefix + 'test');
        return {
          match: async (url) => cacheEntries.get(url)?.clone(),
          addAll: async (requests) => {
            for (const request of requests) {
              assert.equal(request.credentials, 'omit');
              assert.equal(request.redirect, 'error');
              cacheEntries.set(request.url, new Response(request.url === offlineUrl ? 'Offline shell' : 'Icon'));
            }
          },
        };
      },
      keys: async () => cacheKeys,
      delete: async (key) => { deleted.push(key); },
    },
    self: {
      registration: { scope },
      location: { href: new URL('sw.js?release=test', scope).href },
      addEventListener: (type, handler) => listeners.set(type, handler),
      skipWaiting: async () => { workerState.skipped = true; },
      clients: { claim: async () => { workerState.claimed = true; } },
    },
  });
  function dispatch(type, input = {}) {
    let result;
    listeners.get(type)({
      waitUntil: (promise) => { result = promise; },
      respondWith: (promise) => { result = promise; },
      ...input,
    });
    return result;
  }
  return { dispatch, cacheEntries, deleted, workerState, offlineUrl, iconUrl, prefix };
}

for (const scope of ['https://typeready.example.test/', 'https://host.example.test/typeready/']) {
  test('only the public offline shell is cached at ' + scope, async () => {
    const app = worker(scope);
    await app.dispatch('install');
    assert.deepEqual([...app.cacheEntries.keys()], [app.offlineUrl, app.iconUrl]);

    const account = { url: new URL('study/account', scope).href, method: 'GET', mode: 'navigate' };
    const online = await app.dispatch('fetch', { request: account });
    assert.equal(await online.text(), 'Network response');
    app.workerState.online = false;
    const offline = await app.dispatch('fetch', { request: account });
    assert.equal(await offline.text(), 'Offline shell');

    assert.equal(app.dispatch('fetch', { request: { ...account, method: 'POST' } }), undefined);
    assert.equal(app.dispatch('fetch', { request: { ...account, mode: 'cors' } }), undefined);
    assert.equal(app.dispatch('fetch', { request: { ...account, url: 'https://other.example.test/' } }), undefined);
    assert.equal(app.cacheEntries.has(account.url), false);
  });
}

test('update activation preserves unrelated caches', async () => {
  const app = worker('https://typeready.example.test/');
  await app.dispatch('install');
  assert.equal(app.workerState.skipped, false);
  app.dispatch('message', { data: 'other-message' });
  assert.equal(app.workerState.skipped, false);
  await app.dispatch('message', { data: 'activate-update' });
  assert.equal(app.workerState.skipped, true);
  await app.dispatch('activate');
  assert.equal(app.workerState.claimed, true);
  assert.deepEqual(app.deleted, [app.prefix + 'old']);
});
