# runa’s library
A personal, responsive reading library for GitHub Pages. All website assets and the PDF reader library are bundled; no build step, account, or server is required.

## Publish to GitHub Pages

1. Create a new repository (or use your existing library repository after making a backup).
2. Upload the **contents** of this folder (including `assets/`, `index.html`, `style.css`, `app.js`, and `parsers.js`) to the repository root. Do not upload the ZIP itself.
3. In the repository, go to **Settings → Pages**. Choose **Deploy from a branch**, select **main**, and select **/(root)**. Save.
4. Open the GitHub Pages URL once deployment finishes. All paths are relative, so a project-site URL works.

For a local preview, run `python -m http.server 8000` from this folder and visit `http://localhost:8000`. Opening index.html directly as a file may prevent module loading.

## Add books

- Choose a collection: stories, shorts, self improvements, businesses, or interesting things.
- Click **Add book**, enter the title, and select a DOCX or a text-based PDF. Choose the original cover image if available.
- The app detects standalone chapter headers (Prolog/Prologue, Chapter 1, Bab 1, Epilog/Epilogue, etc.). A manuscript without recognized headings receives a single chapter. Standard numbered headers and Roman numerals are recognized.
- Choose **Review or adjust chapter breaks** if required. Use lines like `## Prolog`, `## Chapter 1`, and `## Epilog` to mark breaks. Manual textual edits replace original formatting; otherwise DOCX preserves paragraph spacing, alignment, indentation, basic run-level bold/italic/underline, and paragraph breaks. The reader intentionally normalizes font size/family/color. PDF reconstruction is approximate; scanned PDFs require OCR first.
- Save. Open a cover to enter its reader. Chapter tabs switch to a single chapter; there are no automatic chapter-to-chapter transitions.
- **Book settings** lets you edit metadata, replace a manuscript/cover, adjust chapters, or delete a book.

## Storage and multiple devices

All uploaded books and covers remain in this browser's IndexedDB. GitHub Pages serves the app but does not upload your private manuscripts to GitHub or synchronize devices. Export using **Library backup** and import that backup on another device or after clearing site data. Backups contain the manuscripts and cover images; keep them somewhere private. Use the same URL/browser profile for persistent access. The browser may purge storage under pressure, so keep backups. There is no login/authentication or cross-device cloud sync.

The background images are the supplied desk and reading artwork. The five UI colors are #6A0A1F, #8B2C3C, #6C7A89, #D9DDE2, #F5F2EE. The doorway, ivy and ambient breeze are CSS animations. Reduced-motion preferences are honored. Reader typography is Calibri 11 pt with fallback fonts where Calibri is not installed; title is Calibri 15 pt bold.

PDF.js is bundled under Apache 2.0; its license is included in assets/pdfjs/LICENSE.
