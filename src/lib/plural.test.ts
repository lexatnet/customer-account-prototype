import { describe, expect, it } from 'vitest';

import { formatPositions, pluralRu } from './plural';

describe('pluralRu', () => {
  it('выбирает форму по последней цифре', () => {
    const forms = (count: number) => pluralRu(count, 'позиция', 'позиции', 'позиций');

    expect(forms(1)).toBe('позиция');
    expect(forms(2)).toBe('позиции');
    expect(forms(5)).toBe('позиций');
    expect(forms(21)).toBe('позиция');
    expect(forms(22)).toBe('позиции');
    expect(forms(25)).toBe('позиций');
  });

  it('не путает 11–14 с 1–4', () => {
    const forms = (count: number) => pluralRu(count, 'позиция', 'позиции', 'позиций');

    expect(forms(11)).toBe('позиций');
    expect(forms(12)).toBe('позиций');
    expect(forms(13)).toBe('позиций');
    expect(forms(14)).toBe('позиций');
    expect(forms(111)).toBe('позиций');
  });

  it('работает с дательным падежом для «по …»', () => {
    const forms = (count: number) => pluralRu(count, 'позиции', 'позициям', 'позициям');

    expect(forms(1)).toBe('позиции');
    expect(forms(2)).toBe('позициям');
    expect(forms(7)).toBe('позициям');
    expect(forms(11)).toBe('позициям');
  });
});

describe('formatPositions', () => {
  it('склоняет «позиция» по числу', () => {
    expect(formatPositions(1)).toBe('1 позиция');
    expect(formatPositions(2)).toBe('2 позиции');
    expect(formatPositions(5)).toBe('5 позиций');
    expect(formatPositions(11)).toBe('11 позиций');
    expect(formatPositions(21)).toBe('21 позиция');
  });
});
