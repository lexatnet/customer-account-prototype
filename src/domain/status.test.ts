import { describe, expect, it } from 'vitest';

import {
  DEFAULT_STAGE,
  ORDER_STAGES,
  ORDER_STAGE_KEYS,
  getNextStepText,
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
} from './status';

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
      expect(getStateDescription(key).length).toBeGreaterThan(0);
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
    expect(getStateDescription('proposal_ready_approved')).not.toBe(
      getStateDescription('proposal_ready'),
    );
    expect(getStateTitle('proposal_ready_approved')).toBe(getStateTitle('proposal_ready'));
  });
});

describe('переходы', () => {
  it('все ключи известны парсеру', () => {
    for (const key of ORDER_STAGE_KEYS) {
      expect(parseOrderStage(key)).toBe<OrderStageKey>(key);
    }
  });
});
