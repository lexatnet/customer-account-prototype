import { describe, expect, it } from 'vitest';

import {
  DEFAULT_STAGE,
  ORDER_STAGE_KEYS,
  ORDER_STAGES,
  getNextStepText,
  getPausedAt,
  getPaymentLabel,
  getPaymentStatusForStage,
  getStage,
  getStageIndex,
  getStateDescription,
  getStateLabel,
  getStateTitle,
  isActionRequired,
  isChainStopped,
  isInvoiceAvailable,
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

    expect(stage?.label).toBe('Оплата');
    expect(stage?.title).toBe('Счёт готов, ждём оплату');
    expect(stage?.description).toContain('9 из 10');
    expect(stage?.nextHint).toContain('После оплаты');
  });

  it('цепочка называет состояния обработки, оплата живёт в бейдже', () => {
    const labels = ORDER_STAGES.map((stage) => stage.label);

    expect(labels).toEqual(['Получена', 'Подбор', 'Оплата', 'Сборка', 'Отгружено']);
    expect(ORDER_STAGES.filter((stage) => stage.title.includes('Оплачено'))).toEqual([]);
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

describe('состояние заявки в интерфейсе', () => {
  it('у каждого состояния есть заголовок и описание', () => {
    for (const key of ORDER_STAGE_KEYS) {
      expect(getStateTitle(key).length).toBeGreaterThan(0);
      expect(getStateDescription(key).length).toBeGreaterThan(0);
      expect(getStateLabel(key).length).toBeGreaterThan(0);
    }
  });

  it('счёт доступен только после подбора позиций', () => {
    expect(isInvoiceAvailable('received')).toBe(false);
    expect(isInvoiceAvailable('sourcing')).toBe(false);
    expect(isInvoiceAvailable('proposal_ready')).toBe(true);
    expect(isInvoiceAvailable('paid_preparing')).toBe(true);
    expect(isInvoiceAvailable('shipped')).toBe(true);
    expect(isInvoiceAvailable('cancelled')).toBe(false);
  });

  it('оплата не противоречит этапу', () => {
    expect(getPaymentStatusForStage('proposal_ready', 'unpaid')).toBe('unpaid');
    expect(getPaymentStatusForStage('needs_clarification', 'unpaid')).toBe('unpaid');
    expect(getPaymentStatusForStage('paid_preparing', 'unpaid')).toBe('paid');
    expect(getPaymentStatusForStage('shipped', 'unpaid')).toBe('paid');
  });
});

describe('пауза и остановка цепочки', () => {
  it('уточнение ставит цепочку на паузу на этапе подбора', () => {
    expect(getPausedAt('needs_clarification')).toBe('sourcing');
    expect(getStageIndex('sourcing')).toBe(1);
  });

  it('пауза есть только у уточнения', () => {
    const paused = ORDER_STAGE_KEYS.filter((key) => getPausedAt(key) !== null);

    expect(paused).toEqual(['needs_clarification']);
  });

  it('отмена останавливает цепочку целиком', () => {
    expect(ORDER_STAGE_KEYS.filter(isChainStopped)).toEqual(['cancelled']);
    expect(isChainStopped('needs_clarification')).toBe(false);
    expect(isChainStopped('proposal_ready')).toBe(false);
  });
});
