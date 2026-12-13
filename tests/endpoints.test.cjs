const assert = require('node:assert/strict');
const { test } = require('node:test');
require('./register-typescript.cjs');

const { ENDPOINTS, withExtraEndpoints, getEndpointValue, isExternalEndpoint } = require('../config/endpoints.ts');

test('Frankfurt random picks one of the fra-* presets', () => {
  const fra = ENDPOINTS.filter((e) => e.id.startsWith('fra-') && e.value).map((e) => e.value);
  assert.ok(fra.length >= 2);
  for (let i = 0; i < 20; i++) assert.ok(fra.includes(getEndpointValue('fra-random')));
  assert.equal(isExternalEndpoint('fra-random'), null);
});

test('extra endpoints are validated and inserted before the custom option', () => {
  const raw = JSON.stringify([
    { id: 'nl-1', label: 'NL #1', value: '203.0.113.5:2408', flag: 'NL' },
    { id: 'bad-port', label: 'x', value: '203.0.113.5:99999' },
    { id: 'default', label: 'duplicate id', value: '203.0.113.6:2408' },
    { id: 'Bad ID', label: 'x', value: '203.0.113.7:2408' },
    { id: 'inject', label: 'x', value: '1.2.3.4:5\n[Interface]' },
    { id: 'flag', label: 'x', value: '1.2.3.4:5', flag: 'nl' },
    { id: 'v6', label: 'v6', value: '[2606:4700:d0::a29f:c001]:2408' },
  ]);
  const result = withExtraEndpoints(ENDPOINTS, raw);
  const ids = result.map((e) => e.id);
  assert.deepEqual(ids.filter((id) => ['nl-1', 'v6'].includes(id)), ['nl-1', 'v6']);
  for (const rejected of ['bad-port', 'Bad ID', 'inject', 'flag']) assert.ok(!ids.includes(rejected), rejected);
  assert.equal(ids.filter((id) => id === 'default').length, 1);
  assert.ok(ids.indexOf('v6') < ids.indexOf('custom'));
});

test('malformed extra endpoint config is ignored', () => {
  assert.equal(withExtraEndpoints(ENDPOINTS, '{not json'), ENDPOINTS);
  assert.equal(withExtraEndpoints(ENDPOINTS, '{"a":1}'), ENDPOINTS);
  assert.equal(withExtraEndpoints(ENDPOINTS, undefined), ENDPOINTS);
});
