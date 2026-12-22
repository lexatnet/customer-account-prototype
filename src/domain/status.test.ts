import { describe, expect, it } from 'vitest';

import {
  DEFAULT_STAGE,
  ORDER_STAGE_KEYS,
  ORDER_STAGES,
  getNextStepText,
  getPaymentLabel,
  getStage,
  getStageIndex,
  isActionRequired,
  isProcessingStage,
  parseOrderStage,
} from './status';

describe('цепочка статусов', () => {
  it('содержит пять этапов в порядке обработки', () => {
    expect(ORDER_STAGES.map((stage) => stage.key)).toEqual([
      'received',
      'sourcing',
      'proposal_ready',
      'paid_preparing',
      'shipped',
    ]);
  });

  it('индексы этапов идут подряд, у состояний вне цепочки индекса нет', () => {
    expect(getStageIndex('received')).toBe(0);
    expect(getStageIndex('proposal_ready')).toBe(2);
    expect(getStageIndex('shipped')).toBe(4);
    expect(getStageIndex('needs_clarification')).toBeNull();
    expect(getStageIndex('cancelled')).toBeNull();
  });

  it('вне цепочки находятся ровно уточнение и отмена', () => {
    expect(ORDER_STAGE_KEYS.filter((key) => !isProcessingStage(key))).toEqual([
      'needs_clarification',
      'cancelled',
    ]);
  });

  it('действие требуется только на готовом предложении и при уточнении', () => {
    const withAction = ORDER_STAGE_KEYS.filter(isActionRequired);

    expect(withAction).toEqual(['proposal_ready', 'needs_clarification']);
  });

  it('у каждого состояния есть следующий шаг для покупателя', () => {
    for (const key of ORDER_STAGE_KEYS) {
      expect(getNextStepText(key).length).toBeGreaterThan(0);
    }
  });

  it('этап цепочки описывает текущее состояние и следующий шаг', () => {
    const stage = getStage('proposal_ready');

    expect(stage?.title).toBe('Предложение готово');
    expect(stage?.description).toContain('9 из 10');
    expect(stage?.nextHint).toContain('оплатите счёт');
  });
});

describe('разбор состояния', () => {
  it('принимает известные ключи', () => {
    expect(parseOrderStage('sourcing')).toBe('sourcing');
    expect(parseOrderStage('needs_clarification')).toBe('needs_clarification');
  });

  it('отбрасывает мусор и пустые значения', () => {
    expect(parseOrderStage('Sourcing')).toBeNull();
    expect(parseOrderStage('paid')).toBeNull();
    expect(parseOrderStage('')).toBeNull();
    expect(parseOrderStage(null)).toBeNull();
    expect(parseOrderStage(undefined)).toBeNull();
  });

  it('по умолчанию показывает готовое предложение', () => {
    expect(DEFAULT_STAGE).toBe('proposal_ready');
  });
});

describe('оплата', () => {
  it('подписана отдельно от этапов обработки', () => {
    expect(getPaymentLabel('unpaid')).toBe('Не оплачен');
    expect(getPaymentLabel('paid')).toBe('Оплачен');
  });
});
