# Sip Deck

A mobile-friendly drink diary for a Discovery Princess trip. The home screen summarizes drinks logged, unique drinks and venues, non-alcoholic drinks, unfinished drinks, estimated menu value, and average drinks per day since the first log. Logs are grouped by day; expand a day to see its drinks and daily value.

Use the popup to log or edit a drink, find choices by typing or browsing category tabs, record the actual date and time, mark a drink non-alcoholic or unfinished, and add a note. Entries can also be deleted. The home-screen menu manager lets you add places and drinks, filter the saved lists, and update a drink's default menu value. A changed default applies to future logs; it does not rewrite values already saved in the history. The home-screen About button shows the deployed version (`v0.n`, where `n` is the repository's commit count) and installation steps for iOS and Android.

Entries also support optional Low/Medium/High taste and presentation ratings. On a touch screen, swipe a drink-log row left to reveal Delete; deletion still asks for confirmation. New log forms start with a blank venue field and put the most recently used venue first in its suggestions.

Drink Value represents the estimated menu value of logged drinks, not out-of-pocket spending. The app starts with a broad, editable catalog of Discovery Princess venues and common shipboard drinks. Catalog prices are approximate USD estimates, not official or exhaustive menu prices; availability and prices vary. Add custom places and drinks, and change a drink's saved default value from the menu manager or its log form.

The signature-cocktail progress counter covers 94 distinct named cocktail selections from Princess's published May 2025 sample menus for [Good Spirits at Sea](https://www.princess.com/cruise-dining/good-spirits-at-sea), [Bellini's](https://www.princess.com/cruise-dining/bellinis), [Crooners](https://www.princess.com/cruise-dining/crooners), [The MIX](https://www.princess.com/cruise-dining/the-mix), and [Wake View Bar](https://www.princess.com/cruise-dining/wake-view). Find them under the dedicated **Specialty cocktails** filter when logging. Repeated names across menus count once; customizable Bellini flavor choices are not separate entries. Princess labels these menus as samples and warns that selections may vary by ship and change over time, so this is a sourced treasure-hunt list rather than a guarantee of current onboard availability or a complete shipwide inventory. The progress count is based on unique drink names logged at least once.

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
