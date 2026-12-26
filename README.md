# runa’s library — sunlit white edition

A personal, responsive reading sanctuary for GitHub Pages. The website has no build step.

## Publish

1. Extract this ZIP and upload the **contents** to your existing library repository (or a new one).
2. Open GitHub **Settings → Pages**, select **Deploy from a branch**, then **main** and **/(root)**.
3. Visit the GitHub Pages URL once deployment completes.
4. For private, cross-device synchronization, follow **SETUP_FIREBASE.md**. Your Firebase web configuration is already included for runaslibrary-a8393. Complete Google sign-in and owner-only security rules in your console; until that is done or when signed out, local mode remains available. Do not add confidential credentials to GitHub.

For a local preview, use `python -m http.server 8000` from this folder and visit http://localhost:8000. Opening index.html directly may prevent JavaScript modules from loading.

## Explore the library

- Click the edge-to-edge glass sliding door or its hanging “welcome to runa's world” sign. The two panels slide apart, then fade into the white, sunlit library.
- Scroll the collection folders vertically; five distinct collections repeat in a loop.
- Scroll the shelf left/right with the mouse wheel, trackpad, touch swipe, or keyboard arrow keys while the shelf has focus. The resting books display their spines, with a gradual fade at the left and right edges of the shelf. Each spine picks up the colors along the left edge of its own uploaded cover. Hover a spine to swivel its original cover toward you, and click to open. On a touchscreen, tap to reveal the cover, then tap again to open.
- The book opens with a hinged-front-cover animation and turning pages, then the view zooms into the chapter reader. Each book appears once. Short rows are centered and long rows stop at the first and last books.
- Chapters remain separate, each with its own continuous scrolling. Font sizes are Calibri 11 pt and 15 pt for the book title, with sans-serif fallbacks when Calibri is not installed. Use Night mode / Day mode in the reader toolbar; the preference is remembered in each browser and does not change the cover, collections, or shelf.

## Add books

Choose a collection, then **Add book**. Upload a DOCX or selectable-text PDF, and choose an original cover image. Standalone Prolog/Prologue, Chapter 1, Bab 1, Epilog/Epilogue, and other supported chapter headings are detected. Use **Review or adjust chapter breaks** if necessary. In DOCX, paragraph spacing, alignment, indentation and basic emphasis are preserved unless you edit the plain-text chapter review. PDF reconstruction is approximate; scanned PDFs need OCR.

Once signed in and configured, additions and edits are placed in your account's private synchronization queue and published to Firestore. Existing local books are preserved and can be explicitly copied to the signed-in account.

## Backups and storage

**Library backup** exports the current account's library (or your local-device library if signed out) to a JSON backup. Keep this backup private. The app stores local books in IndexedDB; configured cloud mode uses a separate UID-scoped cache and persistent outbox. The project does not upload original DOCX/PDF binaries. Read SETUP_FIREBASE.md for the cloud limits, security rules, and migration instructions.

All pages use solid white with soft, animated patches of light and coconut palm shadows, except when the reader’s night mode is enabled. The Steel & Sangria palette remains unchanged; uploaded covers are displayed as supplied. Book spines use twelve sampled color bands from each cover or a palette fallback. Reduced-motion preferences bypass the cinematic transitions.

PDF.js is bundled under Apache 2.0; its license is included at assets/pdfjs/LICENSE.

## Offline reading

Open the site once over HTTPS while online and allow the first load to finish. After the service worker installs, revisit the same address in the same browser profile to read cached books offline. Keep the account signed in for its local cache. Google sign-in, initial downloads and publishing changes need a connection. Clearing site data removes offline books and pending changes. Back up first.

The bundled Firebase JS SDK is version 11.10.0 (Apache 2.0). The service worker saves only the application files. Books remain in browser storage. If you change the application files, update the cache version in sw.js before deployment and close older tabs to activate the update.
