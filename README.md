# Crossword Rooms (No Accounts Needed)

Multiplayer crossword rooms with live scoring, answer reveal on timer completion, and split-screen questions support.

---

## Deploy to Vercel (1-Click Ready)

This repository is pre-configured for Vercel Serverless deployments:
1. Push this folder to a GitHub repository.
2. In [Vercel Dashboard](https://vercel.com), click **Add New > Project** and import the repository.
3. Under **Environment Variables**, add:
   - `ADMIN_PASSWORD`: your secret admin password (e.g. `mysecretpassword`)
4. Click **Deploy**.
5. Your app is live! Share your Vercel URL with players. Admin portal is at `/admin`.

---

## Run Locally

```bash
node server.js
```
Or with custom admin password:
```bash
ADMIN_PASSWORD=mysecret node server.js
```
Open [http://localhost:3000](http://localhost:3000). Admin portal is at [http://localhost:3000/admin](http://localhost:3000/admin).

---

## Features

1. **SQLite Database Storage**:
   - Zero-dependency built-in SQLite (`node:sqlite`).
   - Locally stored at `./crossword.db`.
   - On Vercel, stored at `/tmp/crossword.db` with auto-expiration for live rooms.
   - Automatically migrates existing `data.json` records if present.

2. **Automatic Answer Reveal When Timer Ends**:
   - During the live game, answers remain masked on the server to prevent cheating.
   - Once the timer expires or the admin ends the game:
     - The crossword grid fills in all solution letters.
     - Unsolved cells highlight with their correct letters.
     - Beside every Across and Down clue, the correct answer is displayed in bold green.

3. **Split-Screen Questions Mode**:
   - Next to the clues heading during the game, players can click **"⧉ Open Questions in New Window (Split Screen)"**.
   - Opens a dedicated, distraction-free questions page (`/questions?code=ROOMCODE`) with a live countdown timer and instant search filter.
   - Players can snap the questions window to one side of their screen and the crossword grid to the other side for an optimal solving experience.
