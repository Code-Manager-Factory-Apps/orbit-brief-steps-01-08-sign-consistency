import { describe, expect, it } from 'vitest';
import { codePointsOf, displayChar, searchUnicode, TRAYS } from './trays';

describe('Unicode search and specimen trays', () => {
  it.each(['A', 'U+0041', 'LATIN CAPITAL LETTER A'])('finds A first for %s', query => {
    expect(searchUnicode(query, 'en').results[0]?.char).toBe('A');
  });
  it('supports literal case, Arabic names, marks, arrows and invalid scalars', () => {
    expect(searchUnicode('a', 'en').results[0]?.char).toBe('a');
    expect(searchUnicode('MEEM', 'ar').results[0]?.char).toBe('م');
    expect(displayChar(searchUnicode('U+0652', 'ar').results[0]!)).toBe('◌ْ');
    expect(searchUnicode('→').results[0]?.char).toBe('→');
    expect(searchUnicode('U+D800').queryKind).toBe('invalid');
  });
  it('keeps supplementary characters as one code point and ships discoverable trays', () => {
    expect(codePointsOf('A😀').map(x => x.hex)).toEqual(['0041', '1F600']);
    expect(TRAYS.map(x => x.id)).toEqual(['context', 'ligatures', 'punctuation', 'numbers', 'symbols']);
  });
});
