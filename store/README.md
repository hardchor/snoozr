# Snoozr on the Chrome Web Store

The extension ZIP supplies the name, summary and icons from [the manifest](../src/manifest.ts). Keep the description, screenshots and promotional tiles outside that ZIP.

1. Paste the [English description](description.txt) into the store listing.
2. Check the [128 × 128 icon](../public/icons/icon128.png) against the [icon guidelines](https://developer.chrome.com/docs/webstore/images#icons). Keep its transparent margins.
3. Upload the [small tile](promo/small.png) (440 × 280) and the [optional marquee](promo/marquee.png) (1400 × 560). Both are 24-bit RGB PNGs without transparency.
4. Upload the screenshots in filename order.

## Promotional tiles

[![Catnap, the sleeping cat in a violet crescent, above a night train](promo/small.png)](promo/small.png)

[![Catnap above a night train crossing a viaduct](promo/marquee.png)](promo/marquee.png)

## Screenshots

Each screenshot is a full-bleed 1280 × 800 RGB PNG. [Google’s screenshot guide](https://developer.chrome.com/docs/webstore/images#screenshots) recommends checking the 640 × 400 preview. Select an image to see the original.

[![Quick snooze with Tomorrow highlighted for the night train to Vienna](screenshots/01-quick-snooze.png)](screenshots/01-quick-snooze.png)

[![A custom return time of 09:15 on Friday, April 16](screenshots/02-pick-a-date.png)](screenshots/02-pick-a-date.png)

[![Three selected trip pages set to return together on April 16 at 09:15](screenshots/03-selected-tabs.png)](screenshots/03-selected-tabs.png)

[![Dark mode with a planning board set to reopen Monday, Wednesday and Friday](screenshots/04-recurring-tabs.png)](screenshots/04-recurring-tabs.png)

[![Three snoozed tabs with notes, a repeating schedule and Wake now controls](screenshots/05-snoozed-tabs.png)](screenshots/05-snoozed-tabs.png)

For retakes, load the production build in a new Chrome profile with sync disabled. Use only fictional pages, icons and notes. Capture the extension content alone, then check the final pixels and metadata before upload.
