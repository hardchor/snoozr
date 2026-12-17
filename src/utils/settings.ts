// Shared settings type and utility for Snoozr extension
// This will be imported wherever settings are needed

export type SnoozrSettings = {
  startOfDay: string; // e.g., '09:00'
  endOfDay: string; // e.g., '18:00'
  startOfWeek: number; // 0=Sunday, 1=Monday, ...
  startOfWeekend: number; // 0=Sunday, 6=Saturday, ...
  openInBg: boolean; // true to open tabs in background
};

export const DEFAULT_SETTINGS: SnoozrSettings = {
  startOfDay: '09:00',
  endOfDay: '18:00',
  startOfWeek: 1, // Monday
  startOfWeekend: 6, // Saturday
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
        ...DEFAULT_SETTINGS,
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
