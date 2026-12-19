export interface RecurrencePattern {
  type: 'daily' | 'weekdays' | 'weekly' | 'monthly';
  daysOfWeek?: number[]; // 0 = Sunday, 1 = Monday, etc.
  dayOfMonth?: number; // 1-31
  time: string; // HH:MM format
  endDate?: number; // Optional timestamp when recurrence ends
}

export interface SnoozedTab {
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
