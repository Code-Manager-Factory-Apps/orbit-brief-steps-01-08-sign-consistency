import { describe, expect, it } from 'vitest';
import { seed } from '../../shared/model';
import { cylinderVisible, interpolateDoc, transformOutline } from './geometry';

describe('proof geometry', () => {
  it('returns finite SVG paths and interpolates treatment without mutating inputs', () => {
    const a = seed('en').a, b = structuredClone(a); b.p.radius = 90;
    const middle = interpolateDoc(a, b, 0.5, 'linear');
    expect(middle.p.radius).toBe(72.5);
    expect(a.p.radius).toBe(55);
    const path = transformOutline('M0 0L40 0L40 40Z', { x: 0, y: 0 }, 'arc', middle, 40);
    expect(path).toMatch(/^M/);
    expect(path).toContain('Z');
    expect(path).not.toMatch(/NaN|Infinity/);
  });
  it('hides the back half of a cylinder', () => {
    const d = seed('en').a; d.p.cylinderRadius = 60;
    expect(cylinderVisible(120, 240, d)).toBe(true);
    expect(cylinderVisible(0, 240, d)).toBe(false);
  });
});
