import { describe, expect, it } from 'vitest';

import {
  DEMO_STATE_GROUPS,
  DEMO_STATE_KEYS,
  demoOrderPath,
  parseDemoNetworkMode,
  withDemoNetwork,
} from './demo';

describe('демо-слой', () => {
  it('состояние по умолчанию отдаётся по адресу без суффикса', () => {
    expect(demoOrderPath('853933', 'proposal_ready')).toBe('api/v1/orders/853933.json');
    expect(demoOrderPath('853933', 'shipped')).toBe('api/v1/orders/853933.shipped.json');
  });

  it('незнакомый режим сети не ломает демо', () => {
    expect(parseDemoNetworkMode('slow')).toBe('slow');
    expect(parseDemoNetworkMode('fail')).toBe('fail');
    expect(parseDemoNetworkMode('nonsense')).toBe('normal');
    expect(parseDemoNetworkMode(null)).toBe('normal');
  });

  it('режим fail падает как обрыв связи', async () => {
    const failing = withDemoNetwork('fail', async () => new Response('{}'));

    await expect(failing('http://localhost/api')).rejects.toBeInstanceOf(TypeError);
  });

  it('режим slow отвечает с задержкой', async () => {
    const slow = withDemoNetwork('slow', async () => new Response('{}'), 30);
    const started = Date.now();

    const response = await slow('http://localhost/api');

    expect(response.status).toBe(200);
    expect(Date.now() - started).toBeGreaterThanOrEqual(25);
  });

  it('обычный режим не добавляет обёрток', () => {
    const base = async () => new Response('{}');

    expect(withDemoNetwork('normal', base)).toBe(base);
  });
});

describe('группы демо-состояний', () => {
  it('покрывают все состояния ровно по одному разу', () => {
    const grouped = DEMO_STATE_GROUPS.flatMap((group) => group.keys);

    expect(grouped).toHaveLength(DEMO_STATE_KEYS.length);
    expect([...grouped].sort()).toEqual([...DEMO_STATE_KEYS].sort());
  });

  it('у каждой группы есть подпись и хотя бы одно состояние', () => {
    for (const group of DEMO_STATE_GROUPS) {
      expect(group.title.trim().length).toBeGreaterThan(0);
      expect(group.keys.length).toBeGreaterThan(0);
    }
  });
});
