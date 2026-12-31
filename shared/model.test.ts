import { describe, expect, it } from 'vitest';
import { defaults, isValidDoc, isValidPair, migrateDoc, migratePair, proofsEqual, seed } from './model';

describe('project model', () => {
  it.each(['en', 'ar', 'mix'] as const)('seeds a valid %s comparison with editable B and pinned A', mode => {
    const pair = seed(mode);
    expect(isValidPair(pair)).toBe(true);
    expect(pair.a.p.radius).toBe(55);
    expect(pair.b.p.radius).toBe(75);
    expect(pair.a).not.toBe(pair.b);
  });
  it('migrates older parameter maps by supplying current defaults', () => {
    const doc = seed('en').b;
    const legacy = { ...doc, p: { radius: 88 } };
    const migrated = migrateDoc(legacy);
    expect(migrated?.p).toEqual({ ...defaults, radius: 88 });
  });
  it('rejects malformed docs and cross-mode pairs', () => {
    expect(isValidDoc({})).toBe(false);
    expect(migratePair({ a: seed('en').a, b: seed('ar').b })).toBeNull();
  });
  it('compares proof parameters and ignores view-only zoom', () => {
    const a = seed('mix').a;
    const b = structuredClone(a);
    b.p.zoom = 2;
    expect(proofsEqual(a, b)).toBe(true);
    b.p.bottomRadius++;
    expect(proofsEqual(a, b)).toBe(false);
  });
});
