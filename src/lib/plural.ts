/**
 * Русские формы множественного числа: 1 позиция, 2 позиции, 5 позиций.
 * Числа 11–14 — исключение: «11 позиций», хотя последняя цифра 1.
 */
export function pluralRu(count: number, one: string, few: string, many: string): string {
  const abs = Math.abs(count);
  const mod10 = abs % 10;
  const mod100 = abs % 100;

  if (mod10 === 1 && mod100 !== 11) {
    return one;
  }

  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return few;
  }

  return many;
}

/** «1 позиция», «2 позиции», «5 позиций» — именительный падеж для подписи. */
export function formatPositions(count: number): string {
  return `${count} ${pluralRu(count, 'позиция', 'позиции', 'позиций')}`;
}
