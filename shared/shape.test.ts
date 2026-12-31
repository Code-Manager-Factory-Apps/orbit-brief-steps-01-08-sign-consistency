import { readFile } from 'node:fs/promises';
import { describe, expect, it } from 'vitest';
import { addLocal, shape } from './fonts';
import { seed } from './model';

describe('font shaping', () => {
  it('shapes Latin and Arabic runs from bundled local font files', async () => {
    const [latinBytes, arabicBytes] = await Promise.all([
      readFile('public/fonts/Inter[opsz,wght].ttf'),
      readFile('public/fonts/IBMPlexSansArabic-Regular.ttf'),
    ]);
    const latinFamily = await addLocal({ name: 'ORBIT-Test-Inter.ttf', size: latinBytes.byteLength, arrayBuffer: async () => latinBytes.buffer.slice(latinBytes.byteOffset, latinBytes.byteOffset + latinBytes.byteLength) } as File, 'en');
    const arabicFamily = await addLocal({ name: 'ORBIT-Test-Arabic.ttf', size: arabicBytes.byteLength, arrayBuffer: async () => arabicBytes.buffer.slice(arabicBytes.byteOffset, arabicBytes.byteOffset + arabicBytes.byteLength) } as File, 'ar');
    const pair = seed('mix');
    const latin = await shape({ ...pair.b.en, font: latinFamily, text: 'AV' }, 'en');
    const arabic = await shape({ ...pair.b.ar, font: arabicFamily, text: 'مِلْح' }, 'ar');
    expect(latin.glyphs.length).toBeGreaterThan(0);
    expect(arabic.glyphs.length).toBeGreaterThan(0);
    expect(latin.warnings).toEqual([]);
    expect(arabic.warnings).toEqual([]);
  });
});
