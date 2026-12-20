// Shared settings type and utility for Snoozr extension
// This will be imported wherever settings are needed

export type SnoozrSettings = {
  preset1?: string;
  preset2?: string;
  preset3?: string;
  calendarStart?: number;
  clock?: 'auto' | '12' | '24';
  startOfDay: string; // e.g., '09:00'
  endOfDay: string; // e.g., '18:00'
  startOfWeek: number; // 0=Sunday, 1=Monday, ...
  startOfWeekend: number; // 0=Sunday, 6=Saturday, ...
  openInBg: boolean; // true to open tabs in background
};

export function regionalWeek(
  locale = Intl.DateTimeFormat().resolvedOptions().locale
) {
  type WeekInfo = { firstDay: number; weekend: number[] };
  const region = new Intl.Locale(locale) as Intl.Locale & {
    getWeekInfo?: () => WeekInfo;
    weekInfo?: WeekInfo;
  };
  const info = region.getWeekInfo?.() ?? region.weekInfo;
  const weekend = info?.weekend ?? [6, 7];
  const first =
    weekend.find((d) => !weekend.includes(d === 1 ? 7 : d - 1)) ?? 6;
  return {
    calendarStart: (info?.firstDay ?? 1) % 7,
    startOfWeekend: first % 7,
    startOfWeek: (first + weekend.length) % 7,
  };
}
export const DEFAULT_SETTINGS: SnoozrSettings = {
  startOfDay: '09:00',
  endOfDay: '18:00',
  ...regionalWeek(),
  openInBg: false, // Default to opening tabs in foreground
};

export async function getSnoozrSettings(): Promise<SnoozrSettings> {
  return new Promise((resolve) => {
    chrome.storage.sync.get('settings', (result) => {
      resolve({ ...DEFAULT_SETTINGS, ...result.settings });
    });
  });
}

function persistSettings(settings: Partial<SnoozrSettings>): Promise<void> {
  return new Promise((resolve, reject) => {
    chrome.storage.sync.get('settings', (result) => {
      if (chrome.runtime?.lastError) {
        reject(chrome.runtime.lastError);
        return;
      }
      const newSettings = {
        ...result.settings,
        ...settings,
      };
      chrome.storage.sync.set({ settings: newSettings }, () => {
        if (chrome.runtime?.lastError) reject(chrome.runtime.lastError);
        else resolve();
      });
    });
  });
}

// A settings update reads and replaces one sync-storage object. Finish each
// write before the next read, even if a previous write failed.
let pending = Promise.resolve();
export function setSnoozrSettings(settings: Partial<SnoozrSettings>) {
  const write = pending.then(() => persistSettings(settings));
  pending = write.catch(() => undefined);
  return write;
}
