import { describe, expect, it } from 'vitest';
import { seed } from './model';
import { hasUncertainSignInline, normalizeSignDoc, parseAmbiguousSignLine, resolveSign } from './sign';

describe('authoritative bilingual signs', () => {
  it('resolves labels, isolated code, physical direction and order from one source', () => {
    const d = seed('mix').b;
    d.en.text = 'Exit'; d.ar.text = 'خروج'; d.sign = { active: true, code: 'C-27', arrow: 'left' };
    const sign = resolveSign(d);
    expect(sign.summaryText).toBe('خروج · Exit · C-27 ←');
    expect(sign.accessibleName).toContain('left arrow');
    expect(sign.order).toEqual(['ar', 'en']);
  });
  it('separates language order from coverage so switching order keeps both scripts visible', () => {
    const d = seed('mix').b;
    d.en.text = 'Gate'; d.ar.text = 'بوابة'; d.sign = { active: true, code: 'B-12', arrow: 'right' };
    d.layout = 'en';
    expect(resolveSign(d).order).toEqual(['en', 'ar']);
    d.layout = 'ar';
    expect(resolveSign(d).order).toEqual(['ar', 'en']);
    d.cover = 'en';
    expect(resolveSign(d).order).toEqual(['ar']);
    expect(resolveSign(d).summaryText).toBe('بوابة · B-12 →');
    d.cover = 'ar';
    expect(resolveSign(d).order).toEqual(['en']);
    expect(resolveSign(d).summaryText).toBe('Gate · B-12 →');
  });
  it('keeps script coverage/order and clears clean legacy inline sign content on migration', () => {
    const d = seed('mix').b; d.inline = 'Gate · بوابة · B-12 →';
    const migrated = normalizeSignDoc(d);
    expect(migrated.inline).toBe('');
    expect(resolveSign(migrated).summaryText).toContain('B-12 →');
    migrated.layout = 'stack';
    expect(resolveSign(migrated).order).toEqual(['ar', 'en']);
  });
  it('preserves authored inline text on middle-dot, bidi, or ambiguous content without fabricating defaults', () => {
    const dotDoc = seed('mix').b;
    dotDoc.inline = 'WAVE · مَوْجَة';
    const dotMigrated = normalizeSignDoc(dotDoc);
    expect(dotMigrated.inline).toBe('WAVE · مَوْجَة');
    expect(dotMigrated.sign).toBeUndefined();

    const bidiDoc = seed('mix').b;
    bidiDoc.inline = 'Where is gate (B-12)? أين البوابة (B-12)؟';
    const bidiMigrated = normalizeSignDoc(bidiDoc);
    expect(bidiMigrated.inline).toBe('Where is gate (B-12)? أين البوابة (B-12)؟');
    expect(bidiMigrated.sign).toBeUndefined();

    const ambigDoc = seed('mix').b;
    ambigDoc.inline = 'Gate · Exit · بوابة · B-12 · C-27 ← →';
    const ambigMigrated = normalizeSignDoc(ambigDoc);
    expect(ambigMigrated.inline).toBe('Gate · Exit · بوابة · B-12 · C-27 ← →');
    expect(ambigMigrated.sign).toBeUndefined();
    expect(hasUncertainSignInline(ambigMigrated)).toBe(true);
  });
  it('reports ambiguous pasted sign data for recovery', () => {
    const result = parseAmbiguousSignLine('Gate · Exit · بوابة · B-12 · C-27 ← →');
    expect(result.ambiguous).toBe(true);
    expect(result.note).toMatch(/Multiple codes/);
  });
});
