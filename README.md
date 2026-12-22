# Projekt Øeuler

Friday beers in Sydenden, rebuilt as a browser game for four. Schauser, Jonas, Johann and Christian race through
short Python, NumPy and Matplotlib questions while each tries to keep his promille on the Ballmer peak.
All drinking is virtual.

The game is a plain static site: no build step and no server of your own. The four browsers talk to each other
through a free Firebase Realtime Database.

## What is in the folder

| File | What it is |
| --- | --- |
| `index.html` | The page: layout, styles and all Danish interface text |
| `spil.js` | The game: rules, drawing, bots and the online sync |
| `opgaver.txt` | The 100 questions and their accepted answers. Edit this freely |
| `firebase-config.js` | Where your Firebase config goes. Says `null` until you fill it in |
| `lib/firebase-rtdb.js` | The Firebase SDK (Google, Apache 2.0), bundled into one file |
| `database.rules.json` | The access rules to paste into the Firebase console |

## 1. Try it on your own machine

The page loads `opgaver.txt` and the SDK as separate files, so open it through a small web server
rather than by double-clicking `index.html`:

```
cd projekt-oeuler
python3 -m http.server 8000
```

Then open <http://localhost:8000> and press **Spil alene mod bots**. Everything except the online lobby works
this way. **Værksted** at the bottom of the page lets you jump between scenes, trigger each ability and
adjust the Ballmer curve with sliders (solo only).

## 2. Put it on GitHub Pages

A separate repository is the simplest route, because it leaves your Hugo site alone.
It ends up at `https://astrockragh.github.io/projekt-oeuler/`.

1. On GitHub, create a new **public** repository called `projekt-oeuler`.
2. On the empty repository page choose **uploading an existing file**, drag in everything from this folder
   (including the `lib` folder) and commit. Or from a terminal in this folder:

   ```
   git init
   git add .
   git commit -m "Projekt Øeuler"
   git branch -M main
   git remote add origin https://github.com/astrockragh/projekt-oeuler.git
   git push -u origin main
   ```
3. Go to **Settings → Pages**. Under **Build and deployment** set **Source** to **Deploy from a branch**,
   pick the `main` branch and the `/ (root)` folder, and save.
4. Wait a minute and open `https://astrockragh.github.io/projekt-oeuler/`.

If you would rather keep it inside your Hugo site, put the folder in Hugo's `static/` directory;
Hugo copies it into the built site untouched.

## 3. Switch on online play (Firebase, free plan)

1. Go to <https://console.firebase.google.com>, sign in with a Google account and create a project.
   The name does not matter and Google Analytics can stay off.
2. In the left menu open **Databases & Storage → Realtime Database** and press **Create database**.
   Pick a location (`europe-west1` is the closest to Copenhagen) and start in **locked mode**.
3. Open the database's **Rules** tab, replace what is there with the contents of `database.rules.json`
   and press **Publish**.
4. Open **Project settings** (the gear icon) **→ General → Your apps**, add a **Web** app (`</>`),
   give it any nickname and register it. You do not need Firebase Hosting. Copy the
   `firebaseConfig = { ... }` object that is shown.
5. In `firebase-config.js` replace `null` with that object, so the line starts
   `window.OEULER_FIREBASE = {`. Make sure it contains a `databaseURL` line. If it does not, copy the
   address shown at the top of the Realtime Database **Data** tab and add it.
6. Upload the changed `firebase-config.js` to the repository.

The config is not a password. Firebase documents that these web keys only identify the project and may sit
in public code; access is decided by the rules from step 3
(<https://firebase.google.com/docs/projects/api-keys>).

## 4. Play

1. One of you opens the page and presses **Opret spil**. That person is the host.
2. The host presses **Kopiér link** and sends the link to the others. A four-letter code also works:
   type it into **Kode** on the front page.
3. Everybody picks a figure. Seats nobody picks are played by bots.
4. The host sets the options and presses **Start spillet**:
   - **Alle kan se hinandens promille**: off hides the other players' meters and their dots on the curve.
   - **Strengt svartjek**: on demands exactly one of the answers listed in `opgaver.txt`.
     Off forgives upper and lower case, spaces and a trailing call such as `(3, 4)`.
   - **Antal problemer**: six by default, about ten to fifteen minutes.
   - **Blackout over**: the promille at which a figure falls asleep on the table. See the note below.

Keys: **Enter** answers or asks for the next task, **arrow up** takes a sip, **arrow down** uses your ability.

## Editing the questions

`opgaver.txt` has one question per line:

```
niveau | spørgsmål | svar ; alternative svar
2 | Jeg har brug for uniforme tilfældige tal, hvad skal jeg bruge? | np.random.rand ; np.random.uniform
```

Level 1 is easy (what you get on the peak), 2 is medium (sober) and 3 is hard (drunk, or on the way up).
The first answer is the one shown as ghost text on the peak. An answer that starts with a full stop, such as
`.append`, also accepts `minliste.append(3)`. Lines starting with `#` are ignored. The page reads the file
every time it loads, so an edit is live as soon as the file is uploaded.

## Good to know

- **Somebody drops out.** When the database notices that a browser is gone, the figure gets four seconds'
  grace and is then played by a bot. A closed tab is noticed at once; a connection that silently dies can take
  a minute or so. When the person comes back (same tab, or the link again and a click on their figure) they
  carry on from wherever the bot left it. If the host disappears, another player becomes host.
- **A round that will not end.** A round ends when three have finished and there is no time limit.
  After three minutes the host gets an **Afslut runden** button for rounds that have got stuck.
- **Blackout at 2.0.** In the game's units a beer is 0.10 and the peak is 0.20, so 2.0 is about twenty beers
  ahead of what you have burned off. It will almost never happen. Lower the number in the lobby
  (0.5, say) if you want to see people asleep on the table.
- **Changing the rules.** The numbers live at the top of `spil.js` in `P0` (peak, time per task, burn-off,
  recharge times) and `SET0` (the lobby defaults).
- **Limits.** The free Firebase plan allows 100 browser tabs connected at once, far more than four friends need.
  A game sends a few small updates per player per second.
- **Privacy.** The rules let anyone who knows the address of the page create and join rooms. Nothing personal is
  stored: a room holds the figures' state and a random id per browser tab. Rooms are not deleted automatically;
  you can remove the `rooms` node in the Firebase console whenever nobody is playing.
- **How it was tested.** The rules and scenes were checked in a scripted browser. Online play was run with two
  to four browsers and the real Firebase SDK against a local stand-in for the database, including dropped
  connections, a host leaving and a late joiner. It has not been run against Google's servers, so the first
  real game is also the first real test of steps 2 and 3 above.

## Credits

The Ballmer peak is from [xkcd 323](https://xkcd.com/323/) by Randall Munroe (CC BY-NC 2.5). The format is a nod to
[Project Euler](https://projecteuler.net). Lettering: Shantell Sans and JetBrains Mono, loaded from Google Fonts.
