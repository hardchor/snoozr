import { ManifestV3Export } from '@crxjs/vite-plugin';

const manifest: ManifestV3Export = {
  manifest_version: 3,
  name: 'Snoozr',
  version: '1.10.0',
  description:
    'Snooze a tab and have it reopen later. Choose a time, leave yourself a note, or set a repeating schedule.',
  permissions: [
    'storage',
    'tabs',
    'alarms',
    'notifications',
    'contextMenus',
    'windows',
  ],
  commands: {
    _execute_action: {
      suggested_key: { default: 'Alt+Shift+S', mac: 'MacCtrl+Shift+S' },
    },
    'repeat-last-snooze': {
      suggested_key: { default: 'Alt+Shift+R', mac: 'MacCtrl+Shift+R' },
      description: 'Repeat the last snooze on this tab',
    },
  },
  action: {
    default_popup: 'popup.html',
    default_icon: {
      '16': 'icons/icon16.png',
      '32': 'icons/icon32.png',
      '48': 'icons/icon48.png',
      '128': 'icons/icon128.png',
    },
  },
  background: {
    service_worker: 'src/background/index.ts',
    type: 'module',
  },
  icons: {
    '16': 'icons/icon16.png',
    '32': 'icons/icon32.png',
    '48': 'icons/icon48.png',
    '128': 'icons/icon128.png',
  },
  options_page: 'options.html',
};

export default manifest;
