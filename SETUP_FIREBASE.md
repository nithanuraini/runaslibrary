# Turn on private cross-device sync

The GitHub Pages app already contains your Firebase web configuration for project **runaslibrary-a8393**. Cloud sync is wired to this project; finish enabling Google Authentication, creating Firestore, and publishing the owner-only rules before signing in. Local-device mode remains available while signed out. You do not need a Google password, service account, OAuth client secret, paid server, or Firebase Storage in the website code. Never place a service-account/private key or password in a GitHub repository.

## 1. Create a project and register the web app (already completed)

1. Visit https://console.firebase.google.com/ and sign in to your Google account.
2. Choose **Create a project**, give it a name such as Runa Library, and finish project creation. Analytics is optional.
3. In the project overview, choose the **Web** app icon (</>) or **Add app → Web** and register a web app.
4. Find the JavaScript configuration object (also available under **Project settings → General → Your apps**). It contains fields such as apiKey, authDomain, projectId, storageBucket, messagingSenderId and appId.
5. Open the package's `firebase-config.js`. Replace the line `export const firebaseConfig = null;` with your complete web configuration object, for example:

   ```js
   export const firebaseConfig = {
     apiKey: "YOUR_PROJECT_WEB_API_KEY",
     authDomain: "your-project.firebaseapp.com",
     projectId: "your-project",
     storageBucket: "value-from-your-console",
     messagingSenderId: "value-from-your-console",
     appId: "value-from-your-console"
   };
   ```

   Use your actual configuration, not these illustrative values. The web config identifies your project; it is not a private credential. The rules in step 3 protect your unpublished manuscripts.

Your project configuration is already filled in. Skip directly to Step 2; the details above are retained for future reference. No analytics SDK is initialized by the library.

## 2. Enable Google authentication

1. In Firebase Console, open **Authentication** and get started.
2. Under **Sign-in method**, enable **Google**. Set a support email if prompted.
3. In **Authentication → Settings → Authorized domains**, add the actual GitHub Pages hostname, e.g. `nithanuraini.github.io` if that is the domain hosting the library. Do not include `https://` or a repository path.
4. If you test using localhost, add `localhost` separately if needed. The real GitHub Pages URL uses HTTPS. Google sign-in uses a popup, including on mobile; allow it when your browser requests permission.

## 3. Configure Firestore securely

1. In Firebase Console, create a **Cloud Firestore** database. Use production/locked mode, not public test mode. Choose a suitable region close to you.
2. Open the **Rules** tab.
3. Open the supplied `firestore.rules` file. Replace `YOUR_GOOGLE_EMAIL` with your exact Google account email (keep the quotation marks).
4. Paste the complete resulting rules into the console and **Publish**. Enter your private email only in the Firebase rules editor; there is no need to expose your email in your public GitHub repository.

Rules require a verified Google email matching the specified owner, and the signed-in user's UID must match the requested data path. Other accounts cannot read or write any library data using these rules. Do not replace them with a public or test-mode rule. Your web application and front-end assets may be public in GitHub Pages; manuscripts are stored separately in the protected database.

The optional `firestore.indexes.json` excludes the large chunk data field from indexing if you use Firebase CLI. It is not required for basic manual-console setup.

Firebase usage is subject to the project's quotas and pricing. The app does not use Firebase Storage. Keep track of Firestore document reads, writes, and storage in the Firebase console; enabling billing or additional paid services is not necessary for the code itself.

## 4. Deploy the website

Upload the **contents** of the extracted ZIP (not the ZIP itself) to the root of the GitHub repository, replacing the former site files. Include assets, JavaScript, CSS, the config, and index.html. Under **Settings → Pages**, deploy from your main branch, root folder.

Use the existing library URL if you want to keep its local browser books. If you change the domain, browser storage cannot automatically carry those books over; use a backup from the old site.

## 5. Sign in once, then use every device

1. Open the website and walk through the door. Choose **Cloud sync → Sign in with Google**.
2. Sign in with the verified Google account you put in your Firestore rules.
3. If you previously uploaded books in the old local version on that device, choose **Copy device books to my account**. This is a one-time explicit migration so the app does not upload a different person's local library automatically. Existing matching book IDs are skipped.
4. Wait for the cloud status to report **Library synced across your signed-in devices**.
5. On another phone, tablet or laptop, visit the same GitHub Pages URL and sign in with the same Google account. New books, titles, cover images, chapter contents, deletions, and the last reading chapter/relative scroll position synchronize automatically.

Google sign-in persists on a browser if the browser supports it. Sign out on a shared device. In private browsing or restrictive mobile browsers, login persistence may be limited.

## 6. Important limits and troubleshooting

- All imported content is parsed on the device; the cloud stores parsed chapter content, formatting metadata and cover artwork, not a downloadable copy of the original DOCX/PDF file. Retain the source files separately.
- A synced book can have up to 35 MiB of serialized data (text and cover). It is split into UTF-8/base64 chunks so no individual Firestore document exceeds its size limit. A large input may remain saved locally with an explicit sync error; reduce the cover/manuscript size before retrying.
- If disconnected after login, changes to cached books are queued in IndexedDB. They synchronize upon reconnecting. On a new device or after sign-out, internet access is required to authenticate and initially download the library.
- Deletions are synced to the cloud; the previous content revision is cleaned up after publication when possible. Keep private backups of anything important.
- When two devices edit the same book, the newer update wins. An older conflicting upload is saved as a separate "(conflict copy)" instead of silently discarding it. Reading position is a relative fraction of chapter height, so exact line position may differ between screens.
- If sign-in works but sync gives *permission denied*, check the exact email in the published rules, email verification, selected project configuration, and Firestore database creation.
- If login says *unauthorized domain*, add the GitHub Pages hostname in Firebase Authentication's authorized domains.
- If you see *popup blocked*, allow sign-in popups for your site or open it in a regular browser instead of an embedded webview.
- If sync fails temporarily, open **Cloud sync → Retry sync**. Pending changes remain cached in that browser. Export a backup before clearing site data.
- Only the web SDK from Firebase's official CDN is loaded, when configured. Internet access is required the first time it loads.

Official references: https://firebase.google.com/docs/web/setup , https://firebase.google.com/docs/auth/web/google-signin , https://firebase.google.com/docs/auth/faq-and-troubleshooting , https://firebase.google.com/docs/firestore/security/rules-conditions , https://firebase.google.com/docs/firestore/quotas
