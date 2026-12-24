# Hosting TableGames Free on Firebase

By default, TableGames runs in **Local / Wi-Fi Sync Mode** so you can test multiple players immediately on your computer with zero setup.

When you're ready to play online with friends over the internet (100% free on Firebase's Spark plan):

## 1. Create a Firebase Project
1. Go to [Firebase Console](https://console.firebase.google.com/) and create a project (Spark free plan — no billing needed).
2. Add a **Web App** (`</>` icon) and copy the `firebaseConfig` values.

## 2. Enable Anonymous Auth & Realtime Database
1. **Authentication → Sign-in method → Anonymous → Enable**.
2. **Realtime Database → Create Database** (pick the region closest to you, start in locked mode — our `database.rules.json` handles access safely).

## 3. Add Your Local Environment File
Copy `.env.example` to `.env.local` inside `html-game/` and paste your config values (including `databaseURL` from Realtime Database!).
Restart `npm run dev` — the header badge will automatically switch to **Online**.

## 4. Deploy to Firebase Hosting
```bash
npm install -g firebase-tools
firebase login
firebase use --add
npm run build
firebase deploy
```
Share the deployed `https://<your-project>.web.app` link with a friend!
