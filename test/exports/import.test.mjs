import { which } from 'agent-bin';
import assert from 'assert';

describe('ESM package export', () => {
  it('loads which', () => {
    assert.strictEqual(typeof which, 'function');
  });
});
