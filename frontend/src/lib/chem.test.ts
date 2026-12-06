import { describe, expect, it } from 'vitest';
import { formatDescriptor, isEmptyMolfile, similarityColor, svgDataUrl, timeAgo } from './chem';
import type { Descriptors } from './types';

const values = { molecular_formula: 'C9H8O4', molecular_weight: 180.159, exact_molecular_weight: 180.042259, ring_count: 1 } as Descriptors;

describe('chem helpers', () => {
  it('formats each descriptor with its own precision', () => {
    expect(formatDescriptor(values, 'molecular_formula')).toBe('C9H8O4');
    expect(formatDescriptor(values, 'molecular_weight')).toBe('180.16');
    expect(formatDescriptor(values, 'exact_molecular_weight')).toBe('180.04226');
    expect(formatDescriptor(values, 'ring_count')).toBe('1');
  });

  it('encodes SVG so markup cannot break out of the data URL', () => {
    expect(svgDataUrl('<svg>"#</svg>')).not.toMatch(/[<>"#]/);
  });

  it('keeps similarity colours inside the valid range', () => {
    expect(similarityColor(2).backgroundColor).toBe('rgba(44, 82, 221, 1)');
    expect(similarityColor(-1).color).toBe('#0f172a');
  });

  it('recognises a blank canvas in both molfile versions', () => {
    expect(isEmptyMolfile('\n  Ketcher\n\n  0  0  0  0  0  0  0  0  0  0999 V2000\nM  END')).toBe(true);
    expect(isEmptyMolfile('\n  Ketcher\n\n  1  0  0  0  0  0  0  0  0  0999 V2000\nM  END')).toBe(false);
    expect(isEmptyMolfile('\n\n\n  0  0  0     0  0            999 V3000\nM  V30 BEGIN CTAB\nM  V30 COUNTS 0 0 0 0 0')).toBe(true);
    expect(isEmptyMolfile('\n\n\n  0  0  0     0  0            999 V3000\nM  V30 BEGIN CTAB\nM  V30 COUNTS 6 5 0 0 0')).toBe(false);
  });

  it('describes elapsed time', () => {
    const now = Date.parse('2026-01-02T12:00:00Z');
    expect(timeAgo('2026-01-02T11:59:40Z', now)).toBe("à l'instant");
    expect(timeAgo('2026-01-02T09:00:00Z', now)).toBe('il y a 3 h');
  });
});
