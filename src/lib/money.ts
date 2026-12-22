/**
 * Форматирование денег. Внутри — только целые копейки: рубли и копейки
 * разделяются арифметикой над целыми, без деления на 100 и обратных
 * float-умножений, поэтому округление не «плывёт».
 */

const NBSP = '\u00A0';
const RUBLE = '₽';

const integerFormatter = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

interface SplitKopecks {
  sign: string;
  rubles: number;
  cents: number;
}

function splitKopecks(kopecks: number): SplitKopecks {
  if (!Number.isInteger(kopecks)) {
    throw new RangeError(`Сумма должна быть целым числом копеек, получено: ${kopecks}`);
  }

  const absolute = Math.abs(kopecks);

  return {
    sign: kopecks < 0 ? '-' : '',
    rubles: Math.trunc(absolute / 100),
    cents: absolute % 100,
  };
}

function centsPart(cents: number): string {
  return String(cents).padStart(2, '0');
}

/** «2 038,00 ₽» — всегда две копейки, для колонок цен и сумм. */
export function formatRubExact(kopecks: number): string {
  const { sign, rubles, cents } = splitKopecks(kopecks);

  return `${sign}${integerFormatter.format(rubles)},${centsPart(cents)}${NBSP}${RUBLE}`;
}

/** «131 786 ₽» — копейки опускаются, если они нулевые, для итогов. */
export function formatRub(kopecks: number): string {
  const { sign, rubles, cents } = splitKopecks(kopecks);
  const body =
    cents === 0
      ? integerFormatter.format(rubles)
      : `${integerFormatter.format(rubles)},${centsPart(cents)}`;

  return `${sign}${body}${NBSP}${RUBLE}`;
}
