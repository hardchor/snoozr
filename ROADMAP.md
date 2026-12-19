# Snoozr priorities after 1.8.0

**Make it safe to forget a tab.** Prevent duplicate reminders first. Then make the same choice easy to repeat across pages.

Reopen the URL, not an unsaved form. Keep URLs and notes in the local profile. No account. Sync preferences and presets only.

18 December 2026 · [1.8.0](https://github.com/hardchor/snoozr/releases/tag/v1.8.0) · 10 open [issues](https://github.com/hardchor/snoozr/issues) and 19 open [Ideas discussions](https://github.com/hardchor/snoozr/discussions/categories/ideas) (D). Ranks reflect risk to a saved page, effort saved, user requests and dependencies. Votes indicate interest, not usage.

## Now: protect scheduled returns

1. **Prevent duplicates on retry** (new finding, no ticket). The [worker](https://github.com/hardchor/snoozr/blob/v1.8.0/src/background/commands.ts#L49-L54) saves before closing the original. If closing fails, the [popup](https://github.com/hardchor/snoozr/blob/v1.8.0/src/popup/Popup.tsx#L80-L87) accepts another attempt. With mocked Chrome calls, retry left two records and two alarms. When scheduling or storage failed instead, retry left just one. I don’t know how often this happens in practice. Distinguish “saved but could not close” from a failed save. A retry must leave one record and one alarm.
2. **Verify Chrome late starts** ([#56](https://github.com/hardchor/snoozr/issues/56), [#71](https://github.com/hardchor/snoozr/pull/71)). Start at 15:00 with a 10:00 recurring tab. Delay profile selection. Expect one background open and the next future alarm. The [automated test](https://github.com/hardchor/snoozr/blob/v1.8.0/src/background/__tests__/index.vitest.ts#L269) simulates this. Confirm on the affected profile before closing. No evidence yet that switching to one shared alarm would solve this.
3. **Verify Brave on Linux Mint** ([#55](https://github.com/hardchor/snoozr/issues/55), [#72](https://github.com/hardchor/snoozr/pull/72)). Compare a five-minute timer, a recurring wake and Wake now. If late, switch tabs after a minute. Distinguish missing alarms from failed opens and activity-based recovery.
4. **Retest both Vivaldi reports** ([#58](https://github.com/hardchor/snoozr/issues/58), [#45](https://github.com/hardchor/snoozr/issues/45)). Check toolbar size first, then date selection and the separate window. [The redesign](https://github.com/hardchor/snoozr/pull/75) replaced the one-time calendar, but the recurring end date still uses a native picker. Fix only what still fails.

Run browser checks in parallel with development. A confirmed lost or missed return takes precedence over features.

## Next: fewer clicks per page

5. **Repeat last snooze and keyboard shortcuts** ([#64](https://github.com/hardchor/snoozr/issues/64), [D26](https://github.com/hardchor/snoozr/discussions/26), [D6](https://github.com/hardchor/snoozr/discussions/6)). First feature. Five votes for repeat and four for shortcuts. [Keys 1–9](https://github.com/hardchor/snoozr/blob/v1.8.0/src/popup/views/MainView.tsx#L30-L50) already work inside the popup. Add shortcuts to open it and repeat the last successful choice, plus a visible Repeat action. Reuse a duration or future time, never another page’s title or note. If expired, show the picker. This helps people process tabs one by one without risking a whole batch.
6. **Snooze selected tabs** ([#51](https://github.com/hardchor/snoozr/issues/51), three thumbs-up). Show the count and return time. Close only pages saved and scheduled. Report partial failures together. Retrying must leave successful tabs alone. Keep the single-tab path one click.
7. **Not now** ([#65](https://github.com/hardchor/snoozr/issues/65)). Postpone a returned page with its note intact. Move just this occurrence, never the next regular one.
8. **Recently reopened** ([#66](https://github.com/hardchor/snoozr/issues/66), [D59](https://github.com/hardchor/snoozr/discussions/59), [D52](https://github.com/hardchor/snoozr/discussions/52), [D46](https://github.com/hardchor/snoozr/discussions/46), [D23](https://github.com/hardchor/snoozr/discussions/23)). Four threads mention history. Add opt-in, short-lived local history with re-snooze and clear. No analytics. Keep “Needs attention” separate from successful returns.

## Later: expand scheduling

9. **Until next startup** ([D29](https://github.com/hardchor/snoozr/discussions/29), four votes). Define “next” as the next real profile start, not a worker restart or another window. Reopen the pages in the background with one summary.
10. **Better presets** ([D42](https://github.com/hardchor/snoozr/discussions/42), [D36](https://github.com/hardchor/snoozr/discussions/36)). Offer templates in the editor for tomorrow evening and two mornings from now. Keep the popup short. [Weekend rollover](https://github.com/hardchor/snoozr/blob/v1.8.0/src/utils/presets.ts#L107-L121) already works.
11. **First or last weekday of the month** ([D57](https://github.com/hardchor/snoozr/discussions/57)). Support timesheets and invoices. Current [monthly repeats](https://github.com/hardchor/snoozr/blob/v1.8.0/src/utils/recurrence.ts#L28-L37) use a numbered day. Test short months and custom weekends.
12. **Pause returns** ([D22](https://github.com/hardchor/snoozr/discussions/22)). Resume automatically at a chosen time and give one catch-up summary. Background opening alone does not pause notifications.

## Hold until the need is clearer

13. **Groups, windows and all other tabs** ([#67](https://github.com/hardchor/snoozr/issues/67), [D21](https://github.com/hardchor/snoozr/discussions/21), [D25](https://github.com/hardchor/snoozr/discussions/25)). Require safe selected-tab retries first. Decide how to restore pinned tabs, group names, order and missing windows before closing a whole workspace.
14. **Toolbar options and onboarding** ([D54](https://github.com/hardchor/snoozr/discussions/54), [D20](https://github.com/hardchor/snoozr/discussions/20), badge request in [Suggestions](https://github.com/hardchor/snoozr/discussions/46)). The [icon changed in 1.8.0](https://github.com/hardchor/snoozr/pull/76). Check contrast on affected themes. Prefer a badge for failed returns over a permanent count. Check where new users get stuck before adding a tour.
15. **Cross-device sync** ([#68](https://github.com/hardchor/snoozr/issues/68), [D8](https://github.com/hardchor/snoozr/discussions/8), five votes). Keep manual export and import. Revisit only when users can control which device opens a page and what data leaves their profile.

## Already covered or changed

- [D28](https://github.com/hardchor/snoozr/discussions/28) and [D53](https://github.com/hardchor/snoozr/discussions/53): [Pick a date](https://github.com/hardchor/snoozr/blob/v1.8.0/src/popup/views/CustomSnoozeView.tsx#L21) and [Recurring](https://github.com/hardchor/snoozr/blob/v1.8.0/src/popup/views/RecurringSnoozeView.tsx#L14) use the configurable Start of day. The [picker](https://github.com/hardchor/snoozr/blob/v1.8.0/src/components/TimeField.tsx#L27) uses 24 hours.
- [D27](https://github.com/hardchor/snoozr/discussions/27): get feedback on the redesigned popup before changing it again.
- Closed issues covered by 1.8.0: stale manager writes ([#60](https://github.com/hardchor/snoozr/issues/60)), failed wakes ([#61](https://github.com/hardchor/snoozr/issues/61)), local scheduling ([#62](https://github.com/hardchor/snoozr/issues/62)) and lost drafts ([#63](https://github.com/hardchor/snoozr/issues/63)).

## Release checks

- Confirm that editing, deleting or waking A cannot erase B or open it twice. Failed saves or alarms must leave the source tab open.
- Upgrade from 1.7.1 with synthetic data. Check both backup formats, one-time and repeating entries, and the stored alarm times. Only an explicit Replace may discard unrelated entries.
- Test five overdue pages, including one failed open. Keep the current tab active. Show one summary: “4 opened, 1 needs attention.” Retry only the failed page. Check startup first, alarm first, sleep and real restarts. On-time single wakes must respect the foreground preference.
- Run lint, tests and a packaged build in CI. Separate building from publishing. Check the [listing](https://chromewebstore.google.com/detail/snoozr/neanmknihhggolpkilgbcjhnijhnabdl) after Chrome Web Store publication. Keep the release ZIP separate from listing assets.
