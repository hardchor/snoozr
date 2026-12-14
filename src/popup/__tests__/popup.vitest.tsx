// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import Popup from '../Popup';

const sendMessage = vi.fn();
const page = { id: 7, url: 'https://example.org/', title: 'Original' };
let root: ReturnType<typeof createRoot>;
let host: HTMLDivElement;
beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', () => ({
    matches: false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }));
  vi.stubGlobal('scrollTo', vi.fn());
  vi.stubGlobal('close', vi.fn());
  vi.stubGlobal('chrome', {
    runtime: {
      sendMessage: sendMessage.mockReset().mockResolvedValue({ ok: true }),
    },
    tabs: { query: async () => [page] },
    storage: {
      local: { get: async () => ({}) },
      sync: { get: (_: unknown, cb: (v: object) => void) => cb({}) },
    },
  });
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 12, 8));
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => {
    root.render(<Popup />);
  });
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it('sends the displayed Saturday 09:00 preset to the worker', async () => {
  const button = Array.from(host.querySelectorAll('button')).find((el) =>
    el.textContent?.includes('This Weekend')
  );
  const wake = new Date(2026, 11, 12, 9);
  expect(button?.textContent).toContain(
    wake.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  );
  await act(async () => button?.click());
  expect(sendMessage.mock.calls[0][0].snooze.tab.wakeTime).toBe(wake.getTime());
});
