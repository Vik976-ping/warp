const assert = require('node:assert/strict');
const { test } = require('node:test');
require('./register-typescript.cjs');

const next = require('../app/api/generate/route.ts');
const { checkRateLimit } = require('../lib/rate-limit.ts');

const validBody = { selectedServices: [], siteMode: 'all', deviceType: 'awg15', endpoint: '192.0.2.1:2408', configFormat: 'wireguard', ipv6: false };
const post = (body, headers = {}) => next.POST(new Request('http://localhost/api/generate', {
  method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body),
}));
const cloudflareStub = (log) => async (url, options = {}) => {
  const { origin } = new URL(url);
  log.push(origin);
  assert.equal(origin, 'https://api.cloudflareclient.com', 'only Cloudflare may be contacted');
  return Response.json(options.method === 'POST' ? { result: { id: 'id', token: 'token' } } : {
    result: { config: { peers: [{ public_key: 'bmXOC+F1FxEMF9dyiK2H5/1SUtzH0JuVo51h2wPfgyo=' }], interface: { addresses: { v4: '172.16.0.2', v6: '2606:4700:110:8a7e::2' } }, client_id: 'AQID' } },
  });
};

test('QR code is rendered locally and responses are not cacheable', async () => {
  const previous = global.fetch; const origins = [];
  global.fetch = cloudflareStub(origins);
  try {
    const response = await post(validBody);
    const json = await response.json();
    assert.equal(response.status, 200, JSON.stringify(json));
    assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.match(json.content.qrCodeBase64, /^data:image\/svg\+xml;utf8,/);
    assert.ok(decodeURIComponent(json.content.qrCodeBase64).includes('<svg'));
    assert.ok(origins.every((o) => o === 'https://api.cloudflareclient.com'));
  } finally { global.fetch = previous; }
});

test('rejects malformed input before contacting Cloudflare', async () => {
  const previous = global.fetch; let calls = 0;
  global.fetch = async () => { calls++; throw new Error('must not be called'); };
  try {
    assert.equal((await post('{not json')).status, 400);
    assert.equal((await post('[]')).status, 400);
    assert.equal((await post({ ...validBody, endpoint: '1.2.3.4:99999' })).status, 400);
    assert.equal((await post({ ...validBody, endpoint: 'a.b:1\n[Interface]' })).status, 400);
    assert.equal((await post({ ...validBody, endpoint: 'no-port' })).status, 400);
    assert.equal((await post({ ...validBody, selectedServices: 'youtube' })).status, 400);
    assert.equal((await post({ ...validBody, dnsId: 5 })).status, 400);
    assert.equal((await post('x'.repeat(40 * 1024))).status, 413);
    assert.equal(calls, 0);
  } finally { global.fetch = previous; }
});

test('accepts domain, IPv4 and bracketed IPv6 endpoints', async () => {
  const previous = global.fetch;
  global.fetch = cloudflareStub([]);
  try {
    for (const endpoint of ['engage.cloudflareclient.com:4500', '162.159.195.1:500', '[2606:4700:d0::a29f:c001]:2408']) {
      const response = await post({ ...validBody, endpoint });
      assert.equal(response.status, 200, endpoint);
    }
  } finally { global.fetch = previous; }
});

test('Cloudflare outages are retried and reported as 502, not 400', async () => {
  const previous = global.fetch; let calls = 0;
  global.fetch = async () => { calls++; return new Response('unavailable', { status: 503 }); };
  try {
    const response = await post(validBody);
    assert.equal(response.status, 502);
    assert.equal(calls, 3);
    assert.match((await response.json()).message, /недоступен/);
  } finally { global.fetch = previous; }
});

test('transient Cloudflare errors are retried successfully', async () => {
  const previous = global.fetch; let failures = 1;
  const ok = cloudflareStub([]);
  global.fetch = async (url, options) => (failures-- > 0 ? new Response('busy', { status: 429 }) : ok(url, options));
  try {
    assert.equal((await post(validBody)).status, 200);
  } finally { global.fetch = previous; }
});

test('unexpected failures do not leak internal messages', async () => {
  const previous = global.fetch; const previousError = console.error;
  console.error = () => {};
  global.fetch = cloudflareStub([]);
  const original = JSON.parse;
  try {
    const response = await next.POST({ headers: new Headers(), text: async () => { throw new Error('secret internal detail'); } });
    assert.equal(response.status, 500);
    assert.ok(!(await response.text()).includes('secret internal detail'));
  } finally { JSON.parse = original; global.fetch = previous; console.error = previousError; }
});

test('rate limiter blocks the Nth+1 request per client and returns Retry-After', async () => {
  const previous = global.fetch; const previousLimit = process.env.RATE_LIMIT_PER_MINUTE;
  global.fetch = cloudflareStub([]);
  process.env.RATE_LIMIT_PER_MINUTE = '2';
  try {
    const a = { 'x-real-ip': '203.0.113.10' };
    assert.equal((await post(validBody, a)).status, 200);
    assert.equal((await post(validBody, a)).status, 200);
    const blocked = await post(validBody, a);
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get('retry-after')) >= 1);
    assert.equal((await post(validBody, { 'x-real-ip': '203.0.113.11' })).status, 200);
  } finally {
    global.fetch = previous;
    process.env.RATE_LIMIT_PER_MINUTE = previousLimit;
  }
});

test('sliding window frees capacity after the window passes', () => {
  assert.equal(checkRateLimit('k', 1, 1000, 0).ok, true);
  assert.equal(checkRateLimit('k', 1, 1000, 500).ok, false);
  assert.equal(checkRateLimit('k', 1, 1000, 1001).ok, true);
  assert.equal(checkRateLimit('k', 0, 1000, 0).ok, true);
});
