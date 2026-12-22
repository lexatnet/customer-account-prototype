import { formatEta } from '../lib/eta';
import { formatRubExact } from '../lib/money';
import type { MatchedOrderItem } from '../types/order';

interface ItemsTableProps {
  items: MatchedOrderItem[];
}

/**
 * Подобранные позиции. Исходное название покупателя стоит первым,
 * предложение поставщика — под ним со стрелкой: связь «что просили →
 * что предлагаем» читается без пояснений.
 */
export function ItemsTable({ items }: ItemsTableProps) {
  return (
    <div className="-mx-4 overflow-x-auto sm:mx-0" data-testid="items-table">
      <table className="w-full min-w-[44rem] border-collapse text-sm">
        <caption className="sr-only">Подобранные позиции заявки</caption>
        <thead>
          <tr className="border-b border-line text-xs tracking-wide text-muted uppercase">
            <th scope="col" className="py-2 pr-2 text-left font-medium">
              №
            </th>
            <th scope="col" className="px-2 py-2 text-left font-medium">
              Позиция
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium whitespace-nowrap">
              Кол-во
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium whitespace-nowrap">
              Цена
            </th>
            <th scope="col" className="px-2 py-2 text-right font-medium whitespace-nowrap">
              Сумма
            </th>
            <th scope="col" className="py-2 pl-2 text-left font-medium whitespace-nowrap">
              Отгрузка
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} className="border-b border-line/70 align-top">
              <td className="py-3 pr-2 text-muted tabular-nums">{item.id}</td>
              <td className="max-w-[30rem] px-2 py-3">
                <p className="font-medium leading-snug text-ink">{item.clientName}</p>
                <p className="mt-1 flex gap-1.5 leading-snug text-ink-soft">
                  <span className="text-muted" aria-hidden="true">
                    →
                  </span>
                  <span>{item.supplierName}</span>
                </p>
                <p className="mt-1 text-xs text-muted">арт. {item.supplierSku}</p>
              </td>
              <td className="px-2 py-3 text-right whitespace-nowrap text-ink-soft">
                {item.quantity} {item.unit}
              </td>
              <td className="px-2 py-3 text-right whitespace-nowrap text-ink-soft">
                {formatRubExact(item.unitPriceKopecks)}
              </td>
              <td className="px-2 py-3 text-right font-medium whitespace-nowrap text-ink">
                {formatRubExact(item.lineTotalKopecks)}
              </td>
              <td className="py-3 pl-2 text-xs leading-snug text-muted">{formatEta(item.eta)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
