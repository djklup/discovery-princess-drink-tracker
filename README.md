# Sip Deck

A mobile-friendly drink diary for a Discovery Princess trip. Add the bars and drinks you order from, log each drink with an optional price, and see your drink, venue, and spend totals.

## Run locally

Use Node.js 20 or newer:

```sh
npm test
python3 -m http.server 8000
```

Open `http://localhost:8000` in your browser. The app has no runtime dependencies. Its service worker caches the app shell for offline use after the first online visit.

## Use on iPhone

1. Push or merge the project to the repository's `main` branch.
2. In GitHub, open **Settings → Pages** and set the source to **GitHub Actions**.
3. Wait for the **Deploy to GitHub Pages** workflow to finish. The site will be at `https://djklup.github.io/discovery-princess-drink-tracker/`.
4. Open that URL in iPhone Safari, tap **Share**, then **Add to Home Screen**. Visit it once while online before relying on offline mode.

Drink history and lists are saved in this browser on this device. They are not uploaded or synced to other devices, so clearing Safari website data will remove the saved tracker.
