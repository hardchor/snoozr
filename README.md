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

## Releasing to Chrome Web Store

Review the [store copy and artwork](store/README.md) before publishing.

> The release script requires the [GitHub CLI](https://cli.github.com/) (`gh`) to be installed and authenticated.

1. **Build the extension ZIP**:
   - If the release PR already set the version, run `pnpm build:zip` from the merged commit.
   - Otherwise, `pnpm bump-and-build <patch|minor|major|x.y.z>` changes the manifest, commits and pushes the change, then builds the ZIP.
2. 🤖 **Run the release script**:
   - Run `./scripts/release.sh`
   - This will:
     - Read the version from `src/manifest.ts`
     - Tag the release in git and push the tag
     - Create a GitHub release and upload the generated zip file as the artefact
3. 📤 **Upload the generated zip** file to the Chrome Web Store Developer Dashboard

> Example: `pnpm bump-and-build minor` will bump the minor version, update the manifest, and build the zip.
