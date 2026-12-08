import { which } from 'agent-bin';
import assert from 'assert';

describe('package export through the TypeScript loader', () => {
  it('loads which', () => {
    assert.strictEqual(typeof which, 'function');
  });
});
