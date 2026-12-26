# runa’s library — coastal edition

A personal, responsive reading sanctuary for GitHub Pages. The website has no build step.

## Publish

1. Extract this ZIP and upload the **contents** to your existing library repository (or a new one).
2. Open GitHub **Settings → Pages**, select **Deploy from a branch**, then **main** and **/(root)**.
3. Visit the GitHub Pages URL once deployment completes.
4. For private, cross-device synchronization, follow **SETUP_FIREBASE.md**. Before configuration the website remains in local mode. Do not add confidential credentials to GitHub.

For a local preview, use `python -m http.server 8000` from this folder and visit http://localhost:8000. Opening index.html directly may prevent JavaScript modules from loading.

## Explore the library

- Click the realistic rectangular green door to see it swing open and move into the warm coastal reading room. The huge window looks out onto the shore before the view reaches the desk.
- Scroll the collection folders vertically; five distinct collections repeat in a loop.
- Scroll the shelf left/right with the mouse wheel, trackpad, touch swipe, or keyboard arrow keys while the shelf has focus. The resting books display their spines. Hover a spine to swivel its original cover toward you, and click to open. On a touchscreen, tap to reveal the cover, then tap again to open.
- The book opens with a hinged-front-cover animation and turning pages, then the view zooms into the chapter reader. With a single book, a single centered spine is shown instead of duplicating that lone book.
- Chapters remain separate, each with its own continuous scrolling. Font sizes are Calibri 11 pt and 15 pt for the book title, with sans-serif fallbacks when Calibri is not installed.

## Add books

Choose a collection, then **Add book**. Upload a DOCX or selectable-text PDF, and choose an original cover image. Standalone Prolog/Prologue, Chapter 1, Bab 1, Epilog/Epilogue, and other supported chapter headings are detected. Use **Review or adjust chapter breaks** if necessary. In DOCX, paragraph spacing, alignment, indentation and basic emphasis are preserved unless you edit the plain-text chapter review. PDF reconstruction is approximate; scanned PDFs need OCR.

Once signed in and configured, additions and edits are placed in your account's private synchronization queue and published to Firestore. Existing local books are preserved and can be explicitly copied to the signed-in account.

## Backups and storage

**Library backup** exports the current account's library (or your local-device library if signed out) to a JSON backup. Keep this backup private. The app stores local books in IndexedDB; configured cloud mode uses a separate UID-scoped cache and persistent outbox. The project does not upload original DOCX/PDF binaries. Read SETUP_FIREBASE.md for the cloud limits, security rules, and migration instructions.

The two original backgrounds and newly generated door, ivy and coastal-room visuals are included. The Steel & Sangria palette remains unchanged; uploaded covers are displayed as supplied. Book spines use a sampled color from each cover or a palette fallback. Reduced-motion preferences bypass the cinematic transitions.

PDF.js is bundled under Apache 2.0; its license is included at assets/pdfjs/LICENSE.
