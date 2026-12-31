# Sip Deck

A mobile-friendly drink diary for a Discovery Princess trip. The home screen puts **Log a drink** and **Quick add** before the cruise summary, with less-used stats tucked into **More stats**. Logs are grouped by day; expand a day to see its drinks and daily value.

Use the popup to log or edit a drink; place and drink are the only required details. Optional details start collapsed and include the date and time, non-alcoholic or unfinished status, ratings, and a note. Menu values are read-only while logging and can be changed in the home-screen menu manager; a changed default applies to future logs and does not rewrite values already saved in history. **Quick add** offers up to ten recently logged, distinct drinks, uses the selected drink's saved menu value, and provides a one-tap option for the most recently used place. New entries can be undone briefly after saving; entries can also be deleted. The home-screen About button shows the deployed version (`v0.n`, where `n` is the repository's commit count) and installation steps for iOS and Android.

Entries also support optional Low/Medium/High taste and presentation ratings. On a touch screen, swipe a drink-log row left to reveal Delete; deletion still asks for confirmation. New log forms start with a blank venue field and put the most recently used venue first in its suggestions.

Drink Value represents the estimated menu value of logged drinks, not out-of-pocket spending. The app starts with a broad, editable catalog of Discovery Princess venues and common shipboard drinks. Catalog prices are approximate USD estimates, not official or exhaustive menu prices; availability and prices vary. Add custom places and drinks, and change a drink's saved default value from the menu manager.

The cocktail-hunt starter list contains 94 distinct named selections gathered from Princess's published May 2025 sample menus for [Good Spirits at Sea](https://www.princess.com/cruise-dining/good-spirits-at-sea), [Bellini's](https://www.princess.com/cruise-dining/bellinis), [Crooners](https://www.princess.com/cruise-dining/crooners), [The MIX](https://www.princess.com/cruise-dining/the-mix), and [Wake View Bar](https://www.princess.com/cruise-dining/wake-view). The source menus show 106 named selections in total (Good Spirits 19, Bellini's 12, Crooners 27, The MIX 26, Wake View 22); 12 repeated appearances were deduplicated. Customizable Bellini flavor choices were not treated as separate drinks. This list includes regular classics, Love Line and premium “Beyond” offerings, and zero-proof picks—it is not a Princess-defined set of 94 signature cocktails. The menus are samples, not proof that every item is currently served on Discovery Princess; availability can vary by ship and sailing and change over time. Use **Manage places, drinks & cocktail hunt** to add items or remove ones you do not want to track. Removing an item only excludes it from hunt progress; it does not delete the drink or its log history. Progress is based on unique included drink names logged at least once.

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
