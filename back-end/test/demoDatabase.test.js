const test = require('node:test');
const assert = require('node:assert/strict');
const { isEphemeralDemoEnabled } = require('../db');

const demoEnv = {
  PDV_DEMO_EPHEMERAL_DB: 'true',
  PDV_DEMO_MODE: 'true',
  PDV_DEMO_PUBLIC: 'true',
  NODE_ENV: 'production',
};

test('allows ephemeral MongoDB only for public production demo', () => {
  assert.equal(isEphemeralDemoEnabled(demoEnv), true);
  assert.equal(isEphemeralDemoEnabled({ ...demoEnv, PDV_DEMO_PUBLIC: 'false' }), false);
  assert.equal(isEphemeralDemoEnabled({ ...demoEnv, PDV_DEMO_MODE: 'false' }), false);
  assert.equal(isEphemeralDemoEnabled({ ...demoEnv, NODE_ENV: 'development' }), false);
  assert.equal(isEphemeralDemoEnabled({ ...demoEnv, PDV_DEMO_EPHEMERAL_DB: 'false' }), false);
});
