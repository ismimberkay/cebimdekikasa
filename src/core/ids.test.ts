import { describe, expect, it } from 'vitest';
import { createId } from './ids';

const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

describe('createId', () => {
  it('returns valid UUID v4 strings', () => {
    const id = createId();
    expect(typeof id).toBe('string');
    expect(id).toMatch(UUID_V4_RE);
  });

  it('generates unique identifiers', () => {
    const count = 1000;
    const ids = new Set<string>();
    for (let i = 0; i < count; i += 1) {
      ids.add(createId());
    }
    expect(ids.size).toBe(count);
  });
});
