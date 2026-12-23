import assert from 'node:assert/strict';
import test from 'node:test';
import { guidesHome, isDeveloper, isGuide } from '../lib/access.ts';

test('the guide index and its descendants are the only regular-user pages', () => {
  assert.ok(isGuide(guidesHome));
  assert.ok(isGuide(guidesHome + '/events/create'));
  for (const url of ['/docs', '/docs/api', '/docs/api/tickets', '/docs/checkout', '/docs/user-guides-old']) {
    assert.equal(isGuide(url), false);
  }
});

test('only a top-level developer role enables internal docs', () => {
  assert.ok(isDeveloper({ roles: ['event-manager', 'developer'] }));
  for (const metadata of [{}, { roles: 'developer' }, { admin: true, roles: ['superadmin'] },
    { organisations: { demo: ['developer'], '*': ['superadmin'] } }]) {
    assert.equal(isDeveloper(metadata), false);
  }
});
