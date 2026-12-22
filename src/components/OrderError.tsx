import type { ApiError } from '../api/contract';

interface OrderErrorProps {
  error: ApiError;
  onRetry: () => void;
}

/**
 * Ошибка запроса — отдельное состояние, а не пустая страница: покупатель
 * должен понимать, что случилось, и иметь кнопку, которая это исправит.
 * Код ошибки показываем мелким текстом — он нужен поддержке, не покупателю.
 */
const ERROR_TEXT: Record<string, { title: string; hint: string }> = {
  order_not_found: {
    title: 'Заявка не найдена',
    hint: 'Проверьте номер заявки или ссылку из письма.',
  },
  network: {
    title: 'Нет связи с сервером',
    hint: 'Проверьте соединение и попробуйте ещё раз.',
  },
  timeout: {
    title: 'Сервер не ответил',
    hint: 'Обычно помогает повторить запрос через минуту.',
  },
  invalid_response: {
    title: 'Сервер ответил не по контракту',
    hint: 'Мы уже знаем об этом — попробуйте обновить страницу позже.',
  },
  internal: {
    title: 'Ошибка на стороне сервера',
    hint: 'Попробуйте ещё раз через минуту.',
  },
};

export function OrderError({ error, onRetry }: OrderErrorProps) {
  const text = ERROR_TEXT[error.code] ?? {
    title: 'Не удалось загрузить заявку',
    hint: 'Попробуйте ещё раз.',
  };

  return (
    <section
      className="rounded-card border border-line bg-surface p-4 sm:p-6"
      data-testid="order-error"
      role="alert"
    >
      <h2 className="text-lg font-semibold text-ink">{text.title}</h2>
      <p className="mt-1 max-w-md text-sm text-ink-soft">{text.hint}</p>

      {error.issues && error.issues.length > 0 ? (
        <ul className="mt-3 space-y-1 text-xs text-muted">
          {error.issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      ) : null}

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-11 items-center justify-center rounded-control bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-ink"
          data-testid="order-retry"
        >
          Повторить
        </button>
        <span className="text-xs text-muted">код: {error.code}</span>
      </div>
    </section>
  );
}
