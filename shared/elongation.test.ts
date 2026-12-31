import { describe, expect, it } from 'vitest';
import { findArabicJoinIndices, getElongationLevel, resetArabicElongation, setArabicElongation } from './elongation';

describe('Arabic elongation', () => {
  it('inserts a reversible, bounded tatweel run at a valid joining boundary', () => {
    const source = 'سلام';
    expect(findArabicJoinIndices(source).length).toBeGreaterThan(0);
    const extended = setArabicElongation(source, {}, 2);
    expect(extended.text).toContain('ــ');
    expect(getElongationLevel(extended.text, extended.p)).toBe(2);
    expect(resetArabicElongation(extended.text, extended.p).text).toBe(source);
  });
  it('does not insert in non-joining or lam-alef-only text and clamps levels', () => {
    expect(setArabicElongation('ا', {}, 3).text).toBe('ا');
    expect(getElongationLevel('سلام', { elongationIndex: -1, elongationCount: 2 })).toBe(0);
    expect(setArabicElongation('كتب', {}, 99).p.elongationCount).toBe(3);
  });
});
