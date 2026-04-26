<p align="center">
  <img src="icons/icon-128.png" width="96" height="96" alt="Extension icon" />
</p>

# Google Maps Defamation Review Calculator

<!-- Readme graphic from assets/readme-graphic.png in native .md format -->
<img src="assets/readme-graphic.png" alt="Readme graphic" />

<br />
<hr />
<br />

In Germany, Google Maps reviews are often unreliable because it's easy to take them down with accusations of defamation ([Google's defamation policy](https://support.google.com/contributionpolicy/answer/16997273)) .

Google started showing the counts of removed reviews in Germany in April 2026, but the numbers are a little hidden away and what impact they would have on the rating if they weren't removed isn't super obvious. This little browser extension embeds a widget in Google Maps that aims to fix that.

Eventually, I would like to collect these defamation statistics on a server and display them on each location without making the user go to the reviews tab first and also possibly make some public aggregated statistics available.

## Important Disclaimer

This is an unofficial third-party experiment. It is not made by Google, endorsed by Google, or connected to Google.

This is also very much a vibe-coded slop app because the hooks in Google Maps are brittle and it's not worth a ton of effort to me. It was built as an experiment, not as a polished product or source of truth.

The numbers may be wrong. The page may be out of date. Google Maps may change. You should check things yourself before trusting anything here.

## What It Does

- Shows an estimated adjusted rating when Google discloses removed reviews.
- Lets you change the assumed average rating of those removed reviews.
- Lets you change how many removed reviews to include within Google's disclosed range.
- Shows a small celebratory note when no removed reviews are disclosed.
- Stores visited places locally so the overview tab can show cached results later.

## Install

### Chrome

1. Clone or download this repo.
2. Run `npm install`.
3. Run `npm run build`.
4. Open `chrome://extensions`.
5. Enable Developer Mode.
6. Click "Load unpacked".
7. Select this folder.

### Firefox

1. Clone or download this repo.
2. Run `npm install`.
3. Run `npm run build`.
4. Open `about:debugging#/runtime/this-firefox`.
5. Click **Load Temporary Add-on**.
6. Choose **`manifest.json`** in the project root (same folder as `dist/` and `styles.css`).

**Temporary add-ons** are dropped when you quit Firefox—repeat the steps after a restart for local testing. To install a build that persists, publish to [Firefox Add-ons (AMO)](https://addons.mozilla.org/developers/) (see below).

**Packaging for AMO:** from the project root, after `npm run build`, you can run `npx web-ext build` (no install required if you use `npx`). That produces a `.zip` / `.xpi` under `web-ext-artifacts/` suitable for upload. You can also zip the same files as the Chrome package (`manifest.json`, `dist/content.bundle.js`, `styles.css`, `icons/*.png`) if you prefer; AMO accepts a source directory archive.

## Privacy

See **[PRIVACY.md](PRIVACY.md)** (updated over time) for the full policy. In short: I don’t sell your data or use it for commercial purposes. The extension stores place data and your assumptions in **local** browser storage; there is no server sync in the current release. If I add a service later, submissions would be **optional** where possible and would include **only public review information Google already shows** on the page (for aggregated stats like percentiles on removal volume), plus **IP addresses** for **spam or abuse protection** only.

Use the `PRIVACY.md` in this repo (or a published copy of the same file) as the **privacy policy URL** in store listings: **Chrome Web Store** and **Firefox Add-ons (AMO)** both ask for a public policy link when you publish.

## Supported Languages

English and German.

## License

MIT.
