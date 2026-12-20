// @vitest-environment jsdom
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { DEFAULT_SNOOZE_PRESETS } from '../../utils/presets';
import {
  DEFAULT_SETTINGS,
  getSnoozrSettings,
  SnoozrSettings,
} from '../../utils/settings';
import useSettings from '../../utils/useSettings';
import SnoozePresetsCard from '../SnoozePresetsCard';
import SnoozrSettingsCard from '../SnoozrSettingsCard';

const host = document.createElement('div');
const create = vi.fn();
let root: ReturnType<typeof createRoot>;
let saved: SnoozrSettings;
const writes: Array<(fail?: boolean) => void> = [];
beforeEach(async () => {
  function Preferences() {
    const [settings, save, loading] = useSettings();
    return (
      <SnoozrSettingsCard
        presets={DEFAULT_SNOOZE_PRESETS}
        settings={settings}
        handleSettingsChange={save}
        settingsLoading={loading}
      />
    );
  }

  saved = { ...DEFAULT_SETTINGS };
  writes.length = 0;
  const runtime: { lastError?: Error } = {};
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('chrome', {
    runtime,
    tabs: { create: create.mockReset() },
    storage: {
      sync: {
        get: (_: unknown, cb: (v: object) => void) => cb({ settings: saved }),
        set: (value: { settings: SnoozrSettings }, cb: () => void) => {
          writes.push((fail) => {
            if (fail) runtime.lastError = new Error('Write rejected');
            else saved = value.settings;
            cb();
            delete runtime.lastError;
          });
        },
      },
    },
  });
  document.body.appendChild(host);
  root = createRoot(host);
  await act(async () => root.render(<Preferences />));
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});

function time(part: string) {
  return host.querySelector<HTMLSelectElement>(
    `[aria-label="Start of day ${part}"]`
  )!;
}
async function select(part: string, value: string) {
  await act(async () => {
    time(part).value = value;
    time(part).dispatchEvent(new Event('change', { bubbles: true }));
  });
}
async function finish(fail = false) {
  await act(async () => writes.shift()!(fail));
}
const status = () => host.querySelector('[role=status]')?.textContent;

it('persists rapid edits to different controls before reporting Saved', async () => {
  await act(async () =>
    host.querySelector<HTMLInputElement>('[type=checkbox]')!.click()
  );
  await select('hours', '07');
  await finish();
  expect(status()).toContain('Saving');
  await finish();
  expect(await getSnoozrSettings()).toMatchObject({
    startOfDay: '07:00',
    openInBg: true,
  });
  expect(status()).toContain('Saved');
});

it('combines hours and minutes selected during a pending save', async () => {
  await select('hours', '07');
  await select('minutes', '15');
  await finish();
  await finish();
  expect((await getSnoozrSettings()).startOfDay).toBe('07:15');
  expect(time('hours').value).toBe('07');
});

it('rolls back a rejected write without dropping later edits', async () => {
  await act(async () =>
    host.querySelector<HTMLInputElement>('[type=checkbox]')!.click()
  );
  await select('minutes', '15');
  await finish(true);
  await finish();
  expect(await getSnoozrSettings()).toMatchObject({
    startOfDay: '09:15',
    openInBg: false,
  });
  expect(host.querySelector<HTMLInputElement>('[type=checkbox]')!.checked).toBe(
    false
  );
  expect(status()).toContain('Could not save');
  await select('hours', '07');
  await finish();
  expect(status()).toContain('Saved');
});

it('prevents a second preset change until the first list has been saved', async () => {
  HTMLDialogElement.prototype.showModal = function showModal() {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function close() {
    this.open = false;
  };
  let complete!: () => void;
  const save = vi.fn(
    () =>
      new Promise<void>((resolve) => {
        complete = resolve;
      })
  );
  await act(async () =>
    root.render(
      <SnoozePresetsCard
        presets={DEFAULT_SNOOZE_PRESETS}
        settings={DEFAULT_SETTINGS}
        loading={false}
        setPresets={save}
      />
    )
  );
  const remove = () =>
    host.querySelector<HTMLButtonElement>('[aria-label="Remove Tomorrow"]')!;
  await act(async () => remove().click());
  await act(async () =>
    host.querySelector<HTMLButtonElement>('dialog button.danger')!.click()
  );
  const edit = host.querySelector<HTMLButtonElement>(
    '[aria-label="Edit In 1 hour"]'
  )!;
  await act(async () => edit.click());
  expect(host.querySelector('dialog')).toBeNull();
  expect(save).toHaveBeenCalledWith(
    DEFAULT_SNOOZE_PRESETS.filter((p) => p.id !== 'tomorrow')
  );
  await act(async () => complete());
  await act(async () => edit.click());
  expect(host.querySelector('dialog h2')?.textContent).toBe('Edit preset');
});

it('opens Chrome shortcut settings from the manager and gives a fallback if blocked', async () => {
  create.mockResolvedValueOnce({}).mockRejectedValueOnce(new Error('blocked'));
  const button = () =>
    Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Configure shortcuts')
    )!;
  await act(async () => button().click());
  expect(create).toHaveBeenCalledExactlyOnceWith({
    url: 'chrome://extensions/shortcuts',
  });
  await act(async () => button().click());
  expect(host.querySelector('[role=alert]')?.textContent).toContain(
    'chrome://extensions/shortcuts'
  );
});
