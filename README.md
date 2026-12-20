# Snoozr Chrome Extension 💤

Temporarily put tabs to sleep and have them reappear exactly when you need them! Snoozr helps you manage your browser tabs by letting you hide tabs until a specific time or date, reducing clutter and improving productivity.

## Features

- 💤 **Snooze Tabs**: Hide tabs until you need them again
- ⏰ **Flexible Timing**: Snooze tabs for preset times (later today, tomorrow, next week) or a custom date/time
- 🔔 **Notifications**: Get notified when your snoozed tabs wake up
- 📋 **Snooze Manager**: View and manage all your snoozed tabs in one place
- 🌙 **Dark Mode Support**: Easy on the eyes with automatic theme detection
- 💾 **Backup & Restore**: Export and import snoozed tabs as versioned JSON

## Technology Stack

- 🛠️ **Vite**: for lightning-fast development and hot module replacement
- 🧰 **TypeScript**: for type safety and enhanced productivity
- ⚛️ **React**: for building dynamic and interactive UI components
- 📦 **CRX**: for easy packaging and distribution of your extension
- 🎨 **Tailwind CSS**: for hassle-free styling
- 🌼 **DaisyUI**: for beautiful UI elements

## Snooze a tab

Click Snoozr in the toolbar or right-click the page and choose **Snooze this tab**. Select a preset or press its number (1–9). The time beside it is when the page will return. To add a note or change the title first, click the page name.

- **Pick a date** for a one-time return. Use the calendar and time controls, then check the date and time on the confirmation button.
- **Recurring** shows the next wake-up as you choose days and a time. The optional end date includes that day.
- **Presets** lets you add and reorder shortcuts. Leave the name blank for an automatic label. Change morning, evening and weekend times in **Settings**.

## Bring a tab back every few hours

Choose **Recurring → Hourly** and pick an interval of 1–24 hours. Without a time window, the first return is one full interval away.

Turn on **Active hours** to start at a fixed local time each day. For example, every four hours from 09:00 through 17:00 brings the tab back at 09:00, 13:00 and 17:00. **Weekdays only** follows your week and weekend settings.

If Chrome misses one or more returns, Snoozr opens the page once in the background, even outside your chosen days or hours. For example, on a Monday–Friday schedule, a missed Friday reminder opens when you start Chrome on Saturday. The next reminder stays on Monday. Snoozr stops after the end date.

## Reuse a time

**Repeat last snooze** uses the current page’s title and URL. It never copies a note. A delay starts again when you click. A fixed date works until it passes. For a recurring snooze, Repeat finds the next valid time for the new page. If the schedule has expired, the shortcut opens the picker.

**Next startup** reopens pages when you restart Chrome. Opening another window doesn’t count. **Undo** in the popup or Snoozed tabs restores the last batch for up to one minute, including a whole window.

**Settings** follows your regional clock, calendar and weekend by default. Change the time format or choose a separate start for the calendar, workweek and weekend.

| Action                   | Mac             | Other platforms |
| ------------------------ | --------------- | --------------- |
| Open Snoozr              | Control+Shift+S | Alt+Shift+S     |
| Repeat on the active tab | Control+Shift+R | Alt+Shift+R     |

In **Settings**, choose up to three presets. Use **Configure shortcuts** to assign their keys or change the defaults above. Choose **Off** to disable a preset shortcut.

Select tabs in Chrome, then open Snoozr. Choose **This tab**, **Selected**, **Group** or **Window**. Pick a time and confirm the group, window or selection. Title and note edits apply only to the current tab.

**Window** closes the window, even if it is the last one. At the scheduled time, the tabs reopen together in a separate window. Chrome may ask for permission to preserve group names and colors. Save unfinished work first.

**Tomorrow night** uses your end-of-day time on the next calendar day. If you customized your presets, add it under **Edit presets**.

If scheduling fails, the tabs stay open. If a reminder was saved but the original tab stayed open, you can close it yourself. Retry the same choice to close the tab without adding a reminder. To change the time or details, edit the reminder in **Snoozed tabs**.

## When a page comes back

**Not now** in the popup gives a reopened page another hour. It keeps your title and note and leaves the next recurring date alone. Snoozr remembers the return for that open tab during this browser session.

To find pages after closing them, turn on **History → Save history**. History is off by default. It keeps up to 50 successful returns in this browser profile, including their times, URLs, titles and notes. History isn’t synced or included in backups.

Click a title to open a copy. **Snooze again** moves the entry to a one-time reminder without closing any open tabs. Clearing history or turning it off deletes the entries without changing your reminders.

## Find or change a snooze

Open **Snoozed tabs**. Press `/` to search titles, URLs and notes. Click a time to reschedule. Clicking a title opens a copy and keeps the snooze. **Wake now** ends a one-time snooze or advances a recurring one.

If Snoozr couldn’t confirm that a page opened, check your open tabs before choosing **Retry** under **Needs attention**.

### Backup and restore

**Export** saves a JSON file with the extension version, export time and your snoozed tabs. Keep it private: it contains URLs, titles and notes.

**Import** accepts a Snoozr export or an older array of tabs. Snoozr reports invalid entries and skips them. **Merge** adds tabs to the current schedule. **Replace** asks for confirmation before replacing all current snoozes, including repeats.

## Development

1. 📥 Clone the repository
2. 🔧 Install dependencies with `pnpm install`
3. 🚀 Start development server with `pnpm dev`
4. 🏗️ Build the extension for production with `pnpm build`

## Releases

1. Change the three-part version in `src/manifest.ts` in the release PR. Keep the existing quoted `version:` field.
2. Review the PR and check **Verify and release Snoozr**. It runs tests, lint, the production build and ZIP validation.
3. Merge into `main`. When the version increases, [GitHub Actions](.github/workflows/release.yml) tags the merged commit and publishes the ZIP on [GitHub Releases](https://github.com/hardchor/snoozr/releases). A change without a version bump does not publish.
4. Review the [store copy and artwork](store/README.md). Upload the GitHub release ZIP to the Chrome Web Store Developer Dashboard manually.

If publication fails, inspect the run and any draft before retrying. An existing tag must point to the same commit. Never move a published tag or replace an existing release to retry.
