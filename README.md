# runa’s library — sunlit white edition · The Afternoon Archive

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

Choose a collection, then **Add book**. Upload a DOCX or PDF, and choose an original cover image. For DOCX, standalone Prolog/Prologue, Chapter 1, Bab 1, Epilog/Epilogue, and other supported chapter headings are detected. Use **Review or adjust chapter breaks** if necessary. In DOCX, paragraph spacing, alignment, indentation and basic emphasis are preserved unless you edit the plain-text chapter review. PDFs retain their original pages including scans. Wide landscape screens pair pages 1–2, 3–4 and so on. Phones and portrait screens show one page. Use arrows, swipe, or type a page number. Fit resets zoom. Night mode leaves printed colors intact. Text notes and typesetting apply to DOCX. For older text imports open Book settings and replace the manuscript with the original PDF. Back up first if you have text highlights.

Once signed in and configured, additions and edits are placed in your account's private synchronization queue and published to Firestore. Existing local books are preserved and can be explicitly copied to the signed-in account.

## Backups and storage

**Library backup** exports the current account's library (or your local-device library if signed out) to a JSON backup. Keep this backup private. The app stores local books in IndexedDB; configured cloud mode uses a separate UID-scoped cache and persistent outbox. PDFs are saved in full in backups and synced books. DOCX remains parsed text. The cloud limit is 35 MiB after encoding including covers (roughly 26 MiB raw PDF before cover). Read SETUP_FIREBASE.md for the cloud limits, security rules, and migration instructions.

All pages use solid white with soft, animated patches of light and coconut palm shadows, except when the reader’s night mode is enabled. The Steel & Sangria palette remains unchanged; uploaded covers are displayed as supplied. Book spines use twelve sampled color bands from each cover or a palette fallback. Reduced-motion preferences bypass the cinematic transitions.

PDF.js is bundled under Apache 2.0; its license is included at assets/pdfjs/LICENSE.

## Offline reading

Open the site once over HTTPS while online and allow the first load to finish. After the service worker installs, revisit the same address in the same browser profile to read cached books offline. Keep the account signed in for its local cache. Google sign-in, initial downloads and publishing changes need a connection. Clearing site data removes offline books and pending changes. Back up first.

The bundled Firebase JS SDK is version 11.10.0 (Apache 2.0). The service worker saves only the application files. Books remain in browser storage. If you change the application files, update the cache version in sw.js before deployment and close older tabs to activate the update.

## The Afternoon Archive

- Tap, click, or swipe the glass to enter. The vertical folders repeat. Use the arrows or scroll to browse them. The horizontal book row ends after the last book.
- Search finds titles across collections. Continue reading and the gold ribbon identify the last book opened in this browser for the active library.
- In the reader, use **Aa** for typography, spacing, width, daylight shadows and focus mode. Tap the page, press Escape or use the corner dots to exit focus mode. Use the chapter tabs or the optional Next button when ready.
- Select text with a mouse or a long press and drag the selection handles. Choose **Highlight · Note** to save the quotation with an optional note. Open Notes to jump to a passage, edit the note or delete it. Inline highlight color requires CSS Custom Highlight support. Notes remain listed even when the browser cannot draw the color.
- Annotations are part of each saved book. They travel in JSON backups and use the same cloud queue as a manuscript edit. Replacing a manuscript may move text. A saved note retains its quotation even if the original position no longer matches. Export a backup before replacing books.
- Deploy to the same repository and URL to retain browser storage. Upload all contents, including the new stylesheet, fonts and service worker. After loading the update online, close all library tabs and reopen the site. If the previous edition is still visible, reload once. Keep a backup before updating.
- Cormorant Garamond, Parisienne and Manrope are bundled with their licenses under assets/fonts. No remote font service is needed.

## Sorting and hashtags

Replace index.html, archive.css, app.js and sw.js together in the same GitHub Pages directory. Keep your current Firebase configuration. Refresh after deployment and reopen the tab if an old offline copy is still visible.

Choose title order or update time on a shelf or in Search. This browser remembers the last choice. Update time includes changes to notes and book details.
Each collection supplies a searchable tag automatically, such as #lore or #self-improvements. In Add a book or the reader's ••• menu, enter optional tags separated by spaces or commas. Use hyphens inside a phrase, like #slow-burn.
Use All tags to filter a shelf. Search all shows clickable tags from all collections. Combine title words and several tags to require every term. Tap a selected tag again to remove it.

## Page annotations

For this reader update, deploy index.html, archive.css, app.js, marks.js, pdf-reader.js and sw.js together in your existing GitHub Pages directory. Keep your Firebase configuration. Refresh the page after deployment. Export a backup before updating.

- Select Pen or Highlight and draw on the page. Select Eraser and tap a stroke to remove it. Read restores normal scrolling, swiping and selection.
- Select + Sticky, then tap a spot on either PDF page or in the chapter. Type your note and drag its header to move it. Use − to fold, the pencil to reopen, and × to delete.
- Annotations save with the book and are included in library backups. PDF marks use page coordinates. Text chapters use relative positions, so changing type size, spacing or screen width can shift marks in relation to the text. For an exact quote, select text in Read mode and use Highlight · Note.
- Annotations add to the existing cloud size limit. Export a library backup regularly, especially when working offline.
