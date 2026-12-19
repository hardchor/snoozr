import React from 'react';
import ReactDOM from 'react-dom/client';

import Popup from './Popup';

import '../index.css';
import './popup.css';

// Mark this document as the extension popup to allow CSS overrides
document.documentElement.classList.add('popup-root');

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>
);
