import { createContext, useContext, useEffect, useRef, useState } from 'react';

import { getCurrentTab } from '../utils/tabs';

export function usePopupDraft() {
  const [activeTab, setActiveTab] = useState<chrome.tabs.Tab | null>(null);
  const [loading, setLoading] = useState(true);
  const [editedTitle, setEditedTitle] = useState('');
  const [editedNote, setEditedNote] = useState('');
  const source = useRef<ReturnType<typeof getCurrentTab> | null>(null);
  useEffect(() => {
    // Reading the context-menu tab consumes its ID. Reuse the lookup in StrictMode.
    source.current ??= getCurrentTab();
    source.current.then((tab) => {
      setActiveTab(tab);
      setLoading(false);
    });
  }, []);
  return {
    activeTab,
    loading,
    editedTitle,
    setEditedTitle,
    editedNote,
    setEditedNote,
  };
}

export const DraftContext = createContext<ReturnType<
  typeof usePopupDraft
> | null>(null);
export function useDraft() {
  const draft = useContext(DraftContext);
  if (!draft) throw new Error('Missing popup draft.');
  return draft;
}
