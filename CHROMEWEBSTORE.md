# Chrome Web Store listing: Snoozr

Last updated: 2026-12-20

## Store listing

**Snoozr** · English · Tools

Snooze a tab and have it reopen later. Choose a time, leave yourself a note, or set a repeating schedule.

[Full description](store/description.txt). Single purpose: close pages now and reopen them at a time the user chooses.

## Graphics and assets

[Store artwork and filenames](store/README.md): 128 × 128 icon, 440 × 280 and 1400 × 560 tiles, five 1280 × 800 screenshots. Screenshots 1–4 show the 1.12.0 popup and selection dialog.

## Permissions

| Permission           | Why                                                                                                                       |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| tabs                 | Read the chosen pages’ addresses, titles, icons, order and pins. Close saved tabs and reopen them on schedule.            |
| tabGroups (optional) | Save and restore tab group names, colors and collapsed state when the user snoozes a group or a window containing groups. |
| storage              | Keep reminders, notes and optional recent history locally. Save preferences and presets in Chrome sync storage.           |
| alarms               | Wake the extension at the scheduled time.                                                                                 |
| notifications        | Show a return summary or warn when a saved tab could not close.                                                           |
| contextMenus         | Offer “Snooze this tab” when the user right-clicks a page.                                                                |

No host permissions.

## Privacy and data use

Snoozr stores chosen URLs, titles, favicons, notes, schedules and group details in the local browser profile. Recent history is optional. Exported backups can include those details. Chrome can sync settings and presets. Snoozr has no account or analytics service. It does not sell data, use it for unrelated purposes or assess creditworthiness.

## Distribution and developer info

Public listing. [Support](https://github.com/hardchor/snoozr/issues) · [Homepage](https://github.com/hardchor/snoozr). Verify the existing dashboard privacy policy URL, publisher contact and regions before submitting.

## Version history

| Version | Date       | Change                                                                                                    | Store status |
| ------- | ---------- | --------------------------------------------------------------------------------------------------------- | ------------ |
| 1.12.1  | 2026-12-20 | Keep the original repeat if Wake now cannot schedule the next one. Restore blank tabs from older backups. | Draft        |
| 1.12.0  | 2026-12-20 | Regional defaults, preset shortcuts, recurring Repeat, Next startup and Undo.                             | Submitted    |
| 1.11.0  | 2026-12-20 | Snooze groups and windows. Add Tomorrow night.                                                            | Draft        |

## Review notes

Choose Next startup and restart Chrome to reopen a page. For Undo, snooze a tab for an hour, then reopen Snoozr within a minute and choose Undo.

Test with a normal window containing two grouped pages. Choose Window, pick a time, and confirm. Allow group access if asked. The window closes, even if it is the last one. A due window returns when Chrome next has a normal window open. Only page addresses reopen, not unsaved form contents.
