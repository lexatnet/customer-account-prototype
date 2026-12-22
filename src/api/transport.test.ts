import { describe, expect, it, vi } from 'vitest';

import { ApiError } from './contract';
import { createHttpTransport } from './transport';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('транспорт', () => {
  it('склеивает базу и путь и отдаёт разобранный JSON', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ ok: true }));
    const transport = createHttpTransport({ baseUrl: '/customer-account-prototype', fetchImpl });

    const body = await transport.getJson('api/v1/orders/853933.json');

    expect(body).toEqual({ ok: true });
    expect(fetchImpl).toHaveBeenCalledWith(
      '/customer-account-prototype/api/v1/orders/853933.json',
      expect.objectContaining({ headers: { accept: 'application/json' } }),
    );
  });

  it('404 превращает в order_not_found с кодом ответа', async () => {
    const transport = createHttpTransport({
      baseUrl: '/',
      fetchImpl: async () =>
        jsonResponse({ error: { code: 'order_not_found', message: 'нет' } }, 404),
    });

    await expect(transport.getJson('api/v1/orders/1.json')).rejects.toMatchObject({
      code: 'order_not_found',
      status: 404,
    });
  });

  it('500 превращает в internal', async () => {
    const transport = createHttpTransport({
      baseUrl: '/',
      fetchImpl: async () => new Response('boom', { status: 500 }),
    });

    await expect(transport.getJson('api/v1/orders/1.json')).rejects.toMatchObject({
      code: 'internal',
      status: 500,
    });
  });

  it('200 без JSON — это invalid_response, а не пустой экран', async () => {
    const transport = createHttpTransport({
      baseUrl: '/',
      fetchImpl: async () => new Response('<html>', { status: 200 }),
    });

    await expect(transport.getJson('api/v1/orders/1.json')).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('обрыв сети — network, а не падение страницы', async () => {
    const transport = createHttpTransport({
      baseUrl: '/',
      fetchImpl: async () => {
        throw new TypeError('Failed to fetch');
      },
    });

    await expect(transport.getJson('api/v1/orders/1.json')).rejects.toBeInstanceOf(ApiError);
    await expect(transport.getJson('api/v1/orders/1.json')).rejects.toMatchObject({
      code: 'network',
    });
  });

  it('молчащий сервер упирается в таймаут', async () => {
    const transport = createHttpTransport({
      baseUrl: '/',
      timeoutMs: 20,
      fetchImpl: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    });

    await expect(transport.getJson('api/v1/orders/1.json')).rejects.toMatchObject({
      code: 'timeout',
    });
  });

  it('отмена вызывающей стороной — не ошибка приложения', async () => {
    const controller = new AbortController();
    const transport = createHttpTransport({
      baseUrl: '/',
      fetchImpl: (_input, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(new DOMException('aborted', 'AbortError'));
          });
        }),
    });

    const request = transport.getJson('api/v1/orders/1.json', controller.signal);
    controller.abort();

    await expect(request).rejects.toMatchObject({ name: 'AbortError' });
  });
});
