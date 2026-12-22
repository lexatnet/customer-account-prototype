import { describe, expect, it } from 'vitest';

import { formatRub, formatRubExact } from './money';

const NBSP = '\u00A0';

describe('formatRubExact', () => {
  it('разделяет тысячи неразрывным пробелом и всегда показывает копейки', () => {
    expect(formatRubExact(203800)).toBe(`2${NBSP}038,00${NBSP}₽`);
    expect(formatRubExact(13178600)).toBe(`131${NBSP}786,00${NBSP}₽`);
  });

  it('дополняет копейки до двух знаков', () => {
    expect(formatRubExact(50)).toBe(`0,50${NBSP}₽`);
    expect(formatRubExact(5)).toBe(`0,05${NBSP}₽`);
    expect(formatRubExact(0)).toBe(`0,00${NBSP}₽`);
  });

  it('ставит минус перед суммой', () => {
    expect(formatRubExact(-455000)).toBe(`-4${NBSP}550,00${NBSP}₽`);
  });

  it('не принимает дробные копейки', () => {
    expect(() => formatRubExact(10.5)).toThrow(RangeError);
  });
});

describe('formatRub', () => {
  it('опускает нулевые копейки', () => {
    expect(formatRub(13178600)).toBe(`131${NBSP}786${NBSP}₽`);
    expect(formatRub(203800)).toBe(`2${NBSP}038${NBSP}₽`);
    expect(formatRub(0)).toBe(`0${NBSP}₽`);
  });

  it('сохраняет копейки, когда они есть', () => {
    expect(formatRub(13178655)).toBe(`131${NBSP}786,55${NBSP}₽`);
  });

  it('считает через целые копейки, без накопления float-погрешности', () => {
    // 1,01 ₽ × 3: при расчёте через рубли с плавающей точкой было бы 3.0300000000000002
    expect(formatRub(101 * 3)).toBe(`3,03${NBSP}₽`);
  });
});
