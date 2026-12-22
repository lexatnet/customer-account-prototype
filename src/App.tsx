import orderData from './data/order.json';
import type { Order } from './types/order';

// Загрузка и валидация данных появятся на следующем этапе; пока — приведение типа.
const order = orderData as Order;

export default function App() {
  return (
    <div className="min-h-dvh bg-bg text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl items-baseline gap-3 px-4 py-4 sm:px-6">
          <span className="text-sm font-semibold tracking-wide text-muted uppercase">
            Кабинет покупателя
          </span>
          <span className="text-sm text-ink-soft">Заявка №{order.number}</span>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <p className="text-ink-soft">
          Каркас готов: данные заявки загружены ({order.items.length} позиций, обработано{' '}
          {order.processedCount} из {order.totalCount}).
        </p>
      </main>
    </div>
  );
}
