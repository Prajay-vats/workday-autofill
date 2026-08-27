# Workday Autofill

A Chrome extension (Manifest V3) that saves your job-application profile once and autofills it into Workday application forms — name, contact info, address, links, most recent education, and most recent job.

All data is stored locally in the browser via `chrome.storage.local`. Nothing is sent to any server.

## How it works

Workday renders forms as custom components rather than plain HTML, so the content script (`content.js`) doesn't rely on fixed field IDs. Instead it:

1. Scans every visible input, textarea, select, and combobox on the page.
2. Reads each control's label from `aria-label`, `aria-labelledby`, an associated `<label>`, the surrounding `data-automation-id` container, or its placeholder.
3. Matches that label text against keyword rules (e.g. "first name", "postal code", "linkedin") to decide which profile field it corresponds to.
4. Fills text inputs by setting the value through React's native input setter and dispatching `input`/`change` events (plain `.value =` assignment doesn't register with Workday's React state).
5. For native `<select>` elements, matches the option text and dispatches `change`.
6. For Workday's custom typeahead/combobox widgets, types the value and clicks the best-matching option from the rendered list.

It never overwrites a field that already has a value, and it skips file inputs — **Chrome does not allow extensions to auto-attach local files**, so resume/cover-letter uploads still need to be done manually.

## Local setup (load unpacked)

1. Open `chrome://extensions` in Chrome.
2. Toggle **Developer mode** on (top right).
3. Click **Load unpacked** and select this folder.
4. Pin the extension, click it, fill in your profile under **Save profile**.
5. Open any Workday job application (`*.myworkdayjobs.com`), click the extension icon, then **Fill this page**.

Tip: keep the browser window at normal/full width — some Workday fields don't render at very small widths.

## Known limitations (MVP)

- Handles one education entry and one job entry. Workday's "Add Another" repeated sections (multiple past jobs, multiple degrees) aren't targeted yet.
- Custom combobox handling is best-effort — Workday's dropdown markup varies by tenant/version, so some dropdowns may need a manual click.
- File uploads (resume, cover letter) are never automated — that's a Chrome security restriction, not a bug.
- EEO / voluntary disclosure / custom screening questions are intentionally left untouched — worth reviewing by hand for accuracy.

## Roadmap ideas

- Multi-entry work history and education sections.
- AI-drafted answers for open-ended screening questions (review-before-submit).
- Support for other ATS platforms (Greenhouse, Lever, iCIMS).
- Resume parsing to auto-populate the profile from an uploaded PDF/DOCX.

## Publishing to the Chrome Web Store

1. Zip the contents of this folder (not the folder itself — the zip root should contain `manifest.json`).
2. Create a [Chrome Web Store developer account](https://chrome.google.com/webstore/devconsole) — one-time $5 registration fee.
3. Upload the zip, add a listing (icon, screenshots, description) and a privacy policy page (required since the extension handles user-entered personal data, even though it's stored locally).
4. Submit for review — typically a few days.

## Monetization notes

- Chrome Web Store no longer supports native in-store payments — billing has to be handled yourself (Stripe, Paddle, LemonSqueezy) with a license-check in the popup.
- A common model for this category: free tier with a daily fill cap, paid tier unlimited — or a one-time lifetime license, which fits job seekers who don't want another subscription for a 2–3 month search.
- The genuinely differentiated (and monetizable) feature over a basic autofill is handling multi-entry sections reliably and drafting answers to custom screening questions — most competitor complaints are about breakage on exactly those two things.

## License

MIT — see `LICENSE`.
