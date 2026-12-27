# Serenitea

Serenitea is a local-first household touchscreen dashboard with a clock, a monthly calendar, and a to-do list. Events can be all day or timed within one day. Tasks can have a due date, and completed tasks can be hidden or cleared.

## Development and verification

Use Node.js 22.12+ on Node 22, or Node 24+.

```sh
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:e2e
```

The development server leaves service worker registration disabled. Use `npm run preview` to try the production build on localhost. The browser suite builds two production releases, serves them under `/Serenitea/`, and exercises offline edits, browser restart, backup replacement, and a failed and successful update. It also checks touch layouts. Set `PW_CHANNEL=chrome` in your shell to use an installed Chrome in place of Playwright Chromium.

## Deployment

1. Push the repository to GitHub. In **Settings → Pages → Build and deployment**, set **Source** to **GitHub Actions**.
2. From the default branch, manually run **Build and deploy to GitHub Pages** in the **Actions** tab. Run it again for each release you want to publish. Settings displays the deployed commit SHA as the app version.
3. Open the deployment URL with its trailing slash. The build uses relative assets, manifest scope, and service worker registration. It also works at the root of a static server. For offline installation on a device, serve the contents of `dist/` via HTTPS. Localhost is suitable for development.

Keep the deployment URL stable. To move between origins or subpaths, export a backup from the old installation and restore it in the new one. [GitHub Pages publishing setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

## Install and update on iPad

Open the HTTPS site in Safari, use **Share → Add to Home Screen**, and turn on **Open as Web App** if the option appears. Before disconnecting Wi-Fi, open Serenitea from its Home Screen icon and confirm **Settings → Offline launch** shows **Ready** there. [Apple’s iPad instructions](https://support.apple.com/guide/ipad/ipad8f1f7a29/ipados)

Serenitea checks for updates when it reconnects, returns to the foreground, and every 30 minutes while visible. An update is ready after the service worker has downloaded the new app files. Finish editing, then choose **Settings → Apply update** to switch to the new version. An already prepared update can also activate after every Serenitea window closes. Failed downloads leave the current release available to use offline.

## Back up and recover data

In **Settings**, choose **Export backup** and save the JSON file somewhere separate from browser storage, such as Files on the iPad. To restore it, choose **Choose backup**, select the JSON file, review the counts, then confirm **Replace local data**. A restore replaces every local event and task in one IndexedDB transaction.

Serenitea requests browser storage protection when available. Browser storage can still be lost or cleared and can be separate between Safari and an installed app. Export regular backups from the installation you use.

## Architecture

```mermaid
flowchart LR
    UI["React dashboard, calendar, to-do list, settings"]
    Domain["Date helpers and backup validation"]
    Store["Dexie household store"]
    DB[("IndexedDB, schema v1")]
    Files["Local JSON file"]
    PWA["Update and offline status"]
    SW["Workbox service worker"]
    Cache[("Precached app files")]
    Host["Static HTTPS host"]
    UI --> Domain
    UI <-->|Live reads and writes| Store
    Store --> Domain
    Store <-->|Transactions| DB
    UI <-->|Backup and restore| Files
    UI <--> PWA
    PWA <-->|Register, check, activate| SW
    Host -->|Versioned app files| SW
    SW <--> Cache
    Cache -->|Offline startup| UI
```

## Physical iPad acceptance

Desktop Chromium automation covers the production app and simulated offline and touch behavior. Run this checklist on the intended iPad and record the model and iPadOS version.

- [ ] **Install.** Add Serenitea to the Home Screen from Safari, open it from the icon, and confirm Offline launch shows Ready.
- [ ] **Standalone.** Confirm Safari’s address and tab bars are absent. Rotate the iPad and check that the dashboard, month grid, and settings fit both ways.
- [ ] **Touch and keyboard.** Create a timed event and an all-day event. Edit and complete a task. With the on-screen keyboard raised, scroll the editor and reach Save and Cancel. Check the native date and time pickers.
- [ ] **Offline launch.** Disable Wi-Fi and cellular data if present. Close Serenitea from the app switcher, reopen from the icon, and create a task and event while offline.
- [ ] **Reboot offline.** With networking still disabled, reboot the iPad, open Serenitea from its icon, and verify that both records remain editable.
- [ ] **Remote update.** Restore connectivity. Deploy a second release while the iPad has an unsaved edit. Background and reopen the app while online, verify the draft stays put, then save it. Apply the prepared update in Settings and check that the version changes and existing records survive. Repeat offline launch on the updated release.
- [ ] **Files backup.** Export JSON to Files. Create a temporary extra task, import the saved backup from Files, and confirm replacement removes the extra task and restores the saved records.
