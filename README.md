# Sip Deck

A mobile-friendly drink diary for a Discovery Princess trip. The home screen summarizes drinks logged, unique drinks and venues, non-alcoholic drinks, unfinished drinks, estimated menu value, and average drinks per day since the first log. Logs are grouped by day; expand a day to see its drinks and daily value.

Use the popup to log or edit a drink, find choices by typing or browsing category tabs, record the actual date and time, mark a drink non-alcoholic or unfinished, and add a note. Entries can also be deleted. The home-screen menu manager lets you add places and drinks, filter the saved lists, and update a drink's default menu value. A changed default applies to future logs; it does not rewrite values already saved in the history. The home-screen About button shows the deployed version (`v0.n`, where `n` is the repository's commit count) and installation steps for iOS and Android.

Drink Value represents the estimated menu value of logged drinks, not out-of-pocket spending. The app starts with a broad, editable catalog of Discovery Princess venues and common shipboard drinks. Catalog prices are approximate USD estimates, not official or exhaustive menu prices; availability and prices vary. Add custom places and drinks, and change a drink's saved default value from the menu manager or its log form.

## Run locally

Use Node.js 20 or newer:

```sh
npm test
python3 -m http.server 8000
```

Open `http://localhost:8000` in your browser. The app has no runtime dependencies. Its service worker caches the app shell for offline use after the first online visit.

## Install on iOS or Android

1. Push or merge the project to the repository's `main` branch.
2. In GitHub, open **Settings → Pages** and set the source to **GitHub Actions**.
3. Wait for the **Deploy to GitHub Pages** workflow to finish. The site will be at `https://djklup.github.io/discovery-princess-drink-tracker/`.
4. On iPhone or iPad, open the URL in Safari, tap **Share**, then **Add to Home Screen**.
5. On Android, open the URL in Chrome, tap **⋮**, then **Install app** or **Add to Home screen**.
6. Visit it once while online before relying on offline mode.

Drink history and lists are saved in this browser on this device. Existing v1 tracker data is migrated the first time the redesigned app opens. Data is not uploaded or synced to other devices, so clearing Safari website data will remove the saved tracker.
