import { describe, expect, it } from 'vitest';

import { formatEta } from './eta';

describe('срок поставки', () => {
  it('диапазон показывается через тире', () => {
    expect(formatEta({ minDays: 2, maxDays: 3 })).toBe('2–3 дн.');
  });

  it('одинаковые границы схлопываются в одно число', () => {
    expect(formatEta({ minDays: 5, maxDays: 5 })).toBe('5 дн.');
  });
});
