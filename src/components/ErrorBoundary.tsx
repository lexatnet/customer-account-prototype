import { Component, type ErrorInfo, type ReactNode } from 'react';

interface ErrorBoundaryState {
  failed: boolean;
}

/**
 * Последний рубеж: если рендер всё же бросил (например, деньги пришли
 * нецелыми копейками), покупатель видит объяснение и кнопку перезагрузки,
 * а не белый экран.
 */
export class ErrorBoundary extends Component<{ children: ReactNode }, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Страница заявки упала при отрисовке:', error, info.componentStack);
  }

  render(): ReactNode {
    if (!this.state.failed) {
      return this.props.children;
    }

    return (
      <section
        className="mx-auto mt-6 max-w-6xl rounded-card border border-line bg-surface p-4 sm:p-6"
        role="alert"
        data-testid="app-crash"
      >
        <h2 className="text-lg font-semibold text-ink">Не удалось показать заявку</h2>
        <p className="mt-1 max-w-md text-sm text-ink-soft">
          Данные пришли в неожиданном виде. Обновите страницу — если повторяется, сообщите номер
          заявки в поддержку.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="mt-4 inline-flex min-h-11 items-center justify-center rounded-control bg-accent px-4 text-sm font-semibold text-white hover:bg-accent-ink"
        >
          Обновить страницу
        </button>
      </section>
    );
  }
}
