import { describe, expect, it } from 'vitest';

import {
  DEFAULT_STAGE,
  ORDER_STAGES,
  ORDER_STAGE_KEYS,
  getNextStepText,
  getOffChainStage,
  getPausedAt,
  getPaymentLabel,
  getStage,
  getStageIndex,
  getStateDescription,
  getStateLabel,
  getStateTitle,
  isChainStopped,
  isOrderStageKey,
  parseOrderStage,
  type OrderStageKey,
  type StatusFacts,
} from './status';

const DEMO_FACTS: StatusFacts = {
  matchedCount: 9,
  totalCount: 10,
  sourcingCount: 1,
  excludedCount: 0,
  substitutionCount: 0,
};

const PROPOSAL_FACTS: StatusFacts = {
  ...DEMO_FACTS,
  sourcingCount: 0,
  excludedCount: 1,
};

const AWAITING_FACTS: StatusFacts = {
  ...DEMO_FACTS,
  sourcingCount: 0,
  excludedCount: 0,
  substitutionCount: 1,
};

const APPROVED_FACTS: StatusFacts = {
  ...DEMO_FACTS,
  matchedCount: 10,
  sourcingCount: 0,
  excludedCount: 0,
};

describe('состояния заявки', () => {
  it('ключ по умолчанию — счёт готов и ждёт оплаты', () => {
    expect(DEFAULT_STAGE).toBe('proposal_ready');
  });

  it('разбирает только известные ключи', () => {
    expect(parseOrderStage('awaiting_approval')).toBe('awaiting_approval');
    expect(parseOrderStage('needs_clarification')).toBeNull();
    expect(parseOrderStage(null)).toBeNull();
    expect(isOrderStageKey('proposal_ready_approved')).toBe(true);
    expect(isOrderStageKey('proposal_ready_excluded')).toBe(false);
  });

  it('у каждого состояния есть заголовок, описание, подсказка и подпись', () => {
    for (const key of ORDER_STAGE_KEYS) {
      expect(getStateTitle(key).length).toBeGreaterThan(0);
      expect(getStateDescription(key, DEMO_FACTS).length).toBeGreaterThan(0);
      expect(getNextStepText(key).length).toBeGreaterThan(0);
      expect(getStateLabel(key).length).toBeGreaterThan(0);
    }
  });

  it('цепочка — пять шагов, и у каждого есть подпись', () => {
    expect(ORDER_STAGES.map((stage) => stage.key)).toEqual([
      'received',
      'sourcing',
      'proposal_ready',
      'paid_preparing',
      'shipped',
    ]);
    expect(ORDER_STAGES.every((stage) => stage.label.length > 0)).toBe(true);
  });

  it('варианты предложения стоят на шаге оплаты, согласование — на подборе', () => {
    expect(getStageIndex('proposal_ready')).toBe(2);
    expect(getStageIndex('proposal_ready_approved')).toBe(2);
    expect(getStageIndex('awaiting_approval')).toBe(1);
    expect(getStageIndex('cancelled')).toBeNull();
  });

  it('согласование — пауза на подборе, отмена — остановка цепочки', () => {
    expect(getPausedAt('awaiting_approval')).toBe('sourcing');
    expect(getPausedAt('sourcing')).toBeNull();

    const stopped = ORDER_STAGE_KEYS.filter(isChainStopped);
    expect(stopped).toEqual(['cancelled']);
  });

  it('подписи шага не путают оплату с предложением', () => {
    expect(getStage('proposal_ready')?.label).toBe('Оплата');
    expect(getStage('paid_preparing')?.label).toBe('Сборка');
    expect(getStage('cancelled')).toBeNull();
  });

  it('оплата — отдельная ось со своими подписями', () => {
    expect(getPaymentLabel('paid')).toBe('Оплачен');
    expect(getPaymentLabel('unpaid')).toBe('Не оплачен');
  });

  it('вариант с заменой отличается текстом, но не этапом', () => {
    expect(getStateDescription('proposal_ready_approved', APPROVED_FACTS)).not.toBe(
      getStateDescription('proposal_ready', DEMO_FACTS),
    );
    expect(getStateTitle('proposal_ready_approved')).toBe(getStateTitle('proposal_ready'));
  });
});

describe('описание из фактов заказа', () => {
  it('на демо-составе показывает те же цифры, что шапка и таблица', () => {
    expect(getStateDescription('sourcing', DEMO_FACTS)).toBe(
      'Подобрано 9 из 10 позиций, по остальным ищем поставщика.',
    );
    expect(getStateDescription('proposal_ready', PROPOSAL_FACTS)).toBe(
      'Счёт выставлен на 9 из 10 позиций, 1 позиция не вошла в заказ.',
    );
    expect(getStateDescription('awaiting_approval', AWAITING_FACTS)).toBe(
      'По 1 позиции точного совпадения нет — предлагаем аналог.',
    );
    expect(getStateDescription('proposal_ready_approved', APPROVED_FACTS)).toBe(
      'Замена согласована: в заказе 10 позиций, счёт перевыставлен.',
    );
  });

  it('не привязано к демо-заказу: другой состав даёт другие цифры', () => {
    const facts: StatusFacts = {
      matchedCount: 2,
      totalCount: 4,
      sourcingCount: 1,
      excludedCount: 1,
      substitutionCount: 0,
    };

    expect(getStateDescription('sourcing', facts)).toBe(
      'Подобрано 2 из 4 позиций, по остальным ищем поставщика; по 1 позиции товар и замену подобрать не удалось — она не войдёт в заказ.',
    );
    expect(getStateDescription('proposal_ready', facts)).toBe(
      'Счёт выставлен на 2 из 4 позиций, 1 позиция не вошла в заказ.',
    );
    expect(
      getStateDescription('sourcing', {
        ...facts,
        matchedCount: 0,
        sourcingCount: 4,
        excludedCount: 0,
      }),
    ).toBe('Подобрано 0 из 4 позиций, по остальным ищем поставщика.');
  });

  it('не обещает аналог, когда товар и замену не удалось подобрать', () => {
    expect(
      getStateDescription('awaiting_approval', {
        matchedCount: 8,
        totalCount: 10,
        sourcingCount: 0,
        excludedCount: 2,
        substitutionCount: 0,
      }),
    ).toBe('По 2 позициям товар и замену подобрать не удалось — они не войдут в заказ.');
    expect(
      getStateDescription('awaiting_approval', {
        matchedCount: 8,
        totalCount: 10,
        sourcingCount: 0,
        excludedCount: 1,
        substitutionCount: 1,
      }),
    ).toBe(
      'По 1 позиции точного совпадения нет — предлагаем аналог. По 1 позиции товар и замену подобрать не удалось — она не войдёт в заказ.',
    );
    expect(
      getStateDescription('sourcing', {
        matchedCount: 8,
        totalCount: 10,
        sourcingCount: 0,
        excludedCount: 2,
        substitutionCount: 0,
      }),
    ).toBe(
      'Подобрано 8 из 10 позиций, по 2 позициям товар и замену подобрать не удалось — они не войдут в заказ.',
    );
  });

  it('склоняет число позиций в обеих формах', () => {
    const single: StatusFacts = {
      matchedCount: 1,
      totalCount: 1,
      sourcingCount: 0,
      excludedCount: 0,
      substitutionCount: 0,
    };

    expect(getStateDescription('proposal_ready', single)).toBe('Счёт выставлен на 1 из 1 позиции.');

    const twoExcluded: StatusFacts = {
      ...single,
      matchedCount: 1,
      totalCount: 4,
      excludedCount: 2,
      substitutionCount: 1,
    };

    expect(getStateDescription('proposal_ready', twoExcluded)).toBe(
      'Счёт выставлен на 1 из 4 позиций, 2 позиции не вошли в заказ (1 позиция на согласовании — пока не в счёте).',
    );
    expect(
      getStateDescription('awaiting_approval', { ...AWAITING_FACTS, substitutionCount: 2 }),
    ).toBe('По 2 позициям точного совпадения нет — предлагаем аналоги.');
  });

  it('не содержит словесных числительных и порядковых слов', () => {
    const sets: StatusFacts[] = [
      DEMO_FACTS,
      PROPOSAL_FACTS,
      AWAITING_FACTS,
      APPROVED_FACTS,
      { matchedCount: 2, totalCount: 4, sourcingCount: 1, excludedCount: 1, substitutionCount: 0 },
    ];

    for (const facts of sets) {
      for (const key of ORDER_STAGE_KEYS) {
        expect(getStateDescription(key, facts)).not.toMatch(/девят|десят|последн|предпоследн/i);
      }
    }
  });

  it('у внецепочечной панели без фактов описание остаётся осмысленным', () => {
    expect(getOffChainStage('awaiting_approval')?.description).toBe(
      'Товар и замену подобрать не удалось.',
    );
    expect(getOffChainStage('cancelled')?.description).toContain('подбор не продолжается');
  });
});

describe('переходы', () => {
  it('все ключи известны парсеру', () => {
    for (const key of ORDER_STAGE_KEYS) {
      expect(parseOrderStage(key)).toBe<OrderStageKey>(key);
    }
  });
});
