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

Open `http://localhost:8000` in your browser. The core tracker has no runtime dependencies. Its service worker caches the app shell for offline use after the first online visit.

## Optional public leaderboard (Supabase)

The public leaderboard is optional. Logging, history, and summaries continue to work offline and stay on the device. Opening the leaderboard requires an internet connection. Anyone can browse the board; publishing requires an email sign-in code entered in the app and a separate opt-in.

Only the chosen display name and aggregate totals (total drinks, unique drinks, and unique venues) are public. The board is ranked by unique drinks tried. Email, account ID, and a private source-device ID are not exposed by the public view. Emails are used by Supabase Auth for sign-in and are not shown on the board. Individual entries, notes, ratings, prices, and drink history are never uploaded. Each device has its own local log; signing in on another device does not merge its history. The app will not overwrite an account's published totals from a different device unless you explicitly confirm the switch. Counts are based on local data, so the board is for fun rather than verification.

### Configure the Supabase project

1. In the Supabase project, open **SQL Editor**, paste the contents of [`supabase/leaderboard.sql`](./supabase/leaderboard.sql), and run it. The script creates the profile table, owner-only write policies, and a public view that excludes account and device IDs.
2. In **Authentication → URL Configuration**, keep the **Site URL** set to `https://djklup.github.io/discovery-princess-drink-tracker/`. The code-entry flow does not use a redirect, so previously added redirect URLs can stay as they are.
3. In **Authentication → Email Templates**, edit both **Magic link or OTP** and **Confirm sign up** to send a code. Include `{{ .Token }}` and remove `{{ .ConfirmationURL }}`. For example, use this body in both templates:

   ```html
   <h2>Sip Deck sign-in code</h2>
   <p>Enter this code in Sip Deck:</p>
   <p style="font-size: 24px; font-weight: 700; letter-spacing: 4px;">{{ .Token }}</p>
   <p>If you did not request this code, you can ignore this email.</p>
   ```

   Updating both templates ensures returning users and new/unconfirmed users receive a code. In the app, enter that code after switching back from Mail—do not tap an email link.
4. Ensure email sign-in is enabled for the project. Supabase's default email delivery may have provider limits; configure custom SMTP in Supabase if delivery is insufficient for your use.
5. The project URL and browser-safe publishable key are configured in [`src/supabase-config.js`](./src/supabase-config.js). Publishable keys are designed to be visible in browser code; never place a Supabase secret or legacy `service_role` key there. Access is constrained by the SQL row-level security policies.

The leaderboard SDK loads only when the leaderboard is opened, so a network or Supabase issue does not prevent the offline tracker from starting.

## Install on iOS or Android

1. Push or merge the project to the repository's `main` branch.
2. In GitHub, open **Settings → Pages** and set the source to **GitHub Actions**.
3. Wait for the **Deploy to GitHub Pages** workflow to finish. The site will be at `https://djklup.github.io/discovery-princess-drink-tracker/`.
4. On iPhone or iPad, open the URL in Safari, tap **Share**, then **Add to Home Screen**.
5. On Android, open the URL in Chrome, tap **⋮**, then **Install app** or **Add to Home screen**.
6. Visit it once while online before relying on offline mode.

Drink history and lists are saved in this browser on this device. Existing v1 tracker data is migrated the first time the redesigned app opens. Data is not uploaded or synced to other devices, so clearing Safari website data will remove the saved tracker.
