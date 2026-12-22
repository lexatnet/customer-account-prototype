import { createElement, isValidElement, type ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

import type { SubstitutionOrderItem } from '../types/order';
import { ApprovalPanel, type ApprovalDecision } from './ApprovalPanel';

function substitution(id: number, clientName: string, sku: string): SubstitutionOrderItem {
  return {
    id,
    clientName,
    quantity: 2,
    unit: 'шт.',
    status: 'substitution',
    supplierName: `Аналог ${clientName}`,
    supplierSku: sku,
    unitPriceKopecks: 100_000,
    lineTotalKopecks: 200_000,
    eta: { minDays: 2, maxDays: 3 },
    reasonCode: 'not_exact_match',
  };
}

type DecideHandler = (itemId: number, decision: ApprovalDecision) => void;

function collectOnClick(node: ReactNode, handlers: Array<() => void>): void {
  if (Array.isArray(node)) {
    for (const child of node) {
      collectOnClick(child, handlers);
    }

    return;
  }

  if (!isValidElement(node)) {
    return;
  }

  const props = node.props as { onClick?: () => void; children?: ReactNode };

  if (typeof props.onClick === 'function') {
    handlers.push(props.onClick);
  }

  collectOnClick(props.children, handlers);
}

describe('панель согласования замен', () => {
  it('для одной замены говорит в единственном числе', () => {
    const html = renderToStaticMarkup(
      createElement(ApprovalPanel, {
        items: [substitution(10, 'Тройник', 'DEMO-010')],
        waitingIds: [10],
        onDecide: () => {},
      }),
    );

    expect(html).toContain('Согласуйте замену');
    expect(html).toContain('Пока решение не принято, заказ стоит');
    expect(html).not.toContain('Согласуйте замены');
  });

  it('для нескольких замен показывает каждую позицию и склоняет тексты', () => {
    const html = renderToStaticMarkup(
      createElement(ApprovalPanel, {
        items: [
          substitution(9, 'Клапан обратный', 'DEMO-009R'),
          substitution(10, 'Тройник', 'DEMO-010'),
        ],
        waitingIds: [9, 10],
        onDecide: () => {},
      }),
    );

    expect(html).toContain('Согласуйте замены');
    expect(html).toContain('по этим позициям');
    expect(html).toContain('по всем заменам');
    expect(html).toContain('Клапан обратный');
    expect(html).toContain('DEMO-009R');
    expect(html).toContain('Тройник');
    expect(html).toContain('DEMO-010');
    expect(html).toContain('data-item-id="9"');
    expect(html).toContain('data-item-id="10"');
  });

  it('метка «Ждёт вашего решения» — только у позиции из waitingIds', () => {
    const html = renderToStaticMarkup(
      createElement(ApprovalPanel, {
        items: [
          substitution(9, 'Клапан обратный', 'DEMO-009R'),
          substitution(10, 'Тройник', 'DEMO-010'),
        ],
        waitingIds: [10],
        onDecide: () => {},
      }),
    );

    expect(html.match(/Ждёт вашего решения/g)).toHaveLength(1);
    expect(html).toMatch(/Тройник[\s\S]{0,200}Ждёт вашего решения/);
  });

  it('каждая кнопка отдаёт решение по своей позиции', () => {
    const onDecide = vi.fn<DecideHandler>();
    const element = ApprovalPanel({
      items: [
        substitution(9, 'Клапан обратный', 'DEMO-009R'),
        substitution(10, 'Тройник', 'DEMO-010'),
      ],
      waitingIds: [9, 10],
      onDecide,
    });
    const handlers: Array<() => void> = [];

    collectOnClick(element, handlers);
    expect(handlers).toHaveLength(4);

    for (const handler of handlers) {
      handler();
    }

    expect(onDecide.mock.calls).toEqual([
      [9, 'approve'],
      [9, 'exclude'],
      [10, 'approve'],
      [10, 'exclude'],
    ]);
  });
});
