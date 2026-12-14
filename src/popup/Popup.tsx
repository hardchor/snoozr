import React from 'react';

import useTheme from '../utils/useTheme';
import { DraftContext, usePopupDraft } from './draft';
import Router from './router';

// Using function declaration per ESLint rule
function Popup(): React.ReactElement {
  // Initialize theme
  useTheme();

  const draft = usePopupDraft();
  return (
    <DraftContext.Provider value={draft}>
      <Router />
    </DraftContext.Provider>
  );
}

export default Popup;
