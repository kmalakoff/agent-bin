const assert = require('assert');
const { which } = require('agent-bin');

describe('CommonJS package export', () => {
  it('loads which', () => {
    assert.strictEqual(typeof which, 'function');
  });
});
