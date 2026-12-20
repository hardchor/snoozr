export interface HourlyPattern {
  type: 'hourly';
  intervalHours: number;
  activeHours?: { start: string; end: string };
  weekdaysOnly?: boolean;
  endDate?: number;
}

interface CalendarPattern {
  type: 'daily' | 'weekdays' | 'weekly' | 'monthly';
  daysOfWeek?: number[]; // 0 = Sunday, 1 = Monday, etc.
  dayOfMonth?: number; // 1-31
  time: string; // HH:MM format
  endDate?: number; // Optional timestamp when recurrence ends
}

export type RecurrencePattern = CalendarPattern | HourlyPattern;

export interface Collection {
  windowId: number;
  groupId?: number;
}
export interface TabLayout {
  batch: string;
  window: boolean;
  index: number;
  pinned: boolean;
  group?: {
    id: number;
    title?: string;
    color: chrome.tabGroups.ColorEnum;
    collapsed: boolean;
  };
}
export interface SnoozedTab {
  layout?: TabLayout;
  wakeStatus?: 'failed' | 'uncertain';
  id: number;
  url?: string;
  title?: string;
  favicon?: string;
  note?: string;
  createdAt: number;
  wakeTime: number;
  isRecurring?: boolean;
  recurrencePattern?: RecurrencePattern;
}

export interface SnoozedTabsExport {
  exportedWithVersion: string;
  exportedAt: number;
  snoozedTabs: SnoozedTab[];
}

export const HISTORY_LIMIT = 50;

export interface ReopenedTab {
  id: number;
  url: string;
  title?: string;
  note?: string;
  openedAt: number;
}

// Reserved upper bound, sorted after every timed snooze. Never schedule an alarm for it.
export const NEXT_STARTUP = 8640000000000000;
export interface UndoReceipt {
  token: string;
  expires: number;
  ids: number[];
}
export type RepeatChoice =
  | { recurrencePattern: RecurrencePattern }
  | { delayMs: number }
  | { wakeTime: number };

export interface SnoozeSource {
  source: number;
  tab: Omit<SnoozedTab, 'id'>;
}

export type SnoozeCommand =
  | ({ type: 'create'; delayMs?: number } & SnoozeSource)
  | {
      type: 'batch';
      collection?: Collection;
      entries: SnoozeSource[];
      delayMs?: number;
    }
  | { type: 'postpone'; source: number; id: number }
  | { type: 'setHistory'; enabled: boolean }
  | { type: 'undo'; token: string }
  | { type: 'clearHistory' }
  | { type: 'resnooze'; id: number; wakeTime: number }
  | { type: 'delete' | 'wake'; id: number }
  | {
      type: 'edit';
      id: number;
      title?: string;
      note?: string;
      wakeTime: number;
      recurrencePattern?: RecurrencePattern;
    }
  | { type: 'merge'; tabs: SnoozedTab[] }
  | { type: 'replace'; tabs: SnoozedTab[] };
