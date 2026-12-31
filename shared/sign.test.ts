import { describe, expect, it } from 'vitest';
import { seed } from './model';
import { normalizeSignDoc, parseAmbiguousSignLine, resolveSign } from './sign';

describe('authoritative bilingual signs', () => {
  it('resolves labels, isolated code, physical direction and order from one source', () => {
    const d = seed('mix').b;
    d.en.text = 'Exit'; d.ar.text = 'خروج'; d.sign = { active: true, code: 'C-27', arrow: 'left' };
    const sign = resolveSign(d);
    expect(sign.summaryText).toBe('خروج · Exit · C-27 ←');
    expect(sign.accessibleName).toContain('left arrow');
    expect(sign.order).toEqual(['ar', 'en']);
  });
  it('keeps script coverage/order and clears old inline sign content on migration', () => {
    const d = seed('mix').b; d.inline = 'Gate · بوابة · B-12 →';
    const migrated = normalizeSignDoc(d);
    expect(migrated.inline).toBe('');
    expect(resolveSign(migrated).summaryText).toContain('B-12 →');
    migrated.layout = 'stack';
    expect(resolveSign(migrated).order).toEqual(['ar', 'en']);
  });
  it('reports ambiguous pasted sign data for recovery', () => {
    const result = parseAmbiguousSignLine('Gate · Exit · بوابة · B-12 · C-27 ← →');
    expect(result.ambiguous).toBe(true);
    expect(result.note).toMatch(/Multiple codes/);
  });
});
