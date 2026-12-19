import { createContext, useContext } from 'react';

import { RecurrencePattern } from '../types';
import { SnoozePreset } from '../utils/presets';
import { SnoozrSettings } from '../utils/settings';

interface PopupState {
  settings: SnoozrSettings;
  presets: SnoozePreset[];
  busy: boolean;
  snooze: (when: number, repeat?: RecurrencePattern) => Promise<void>;
}

export const PopupContext = createContext<PopupState | null>(null);

export function usePopup() {
  const state = useContext(PopupContext);
  if (!state) throw new Error('Missing popup context');
  return state;
}
