const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY?.trim(),
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN?.trim(),
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL?.trim(),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID?.trim(),
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET?.trim(),
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID?.trim(),
  appId: import.meta.env.VITE_FIREBASE_APP_ID?.trim(),
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.databaseURL && firebaseConfig.projectId
);

let cachedServices = null;

export async function getFirebaseServices() {
  if (!isFirebaseConfigured) return null;
  if (cachedServices) return cachedServices;

  const [{ initializeApp, getApps }, { getAuth, signInAnonymously }, dbMod] = await Promise.all([
    import('firebase/app'),
    import('firebase/auth'),
    import('firebase/database'),
  ]);

  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  const db = dbMod.getDatabase(app);

  if (!auth.currentUser) {
    await signInAnonymously(auth);
  }

  cachedServices = {
    app,
    auth,
    db,
    uid: auth.currentUser.uid,
    rtdb: {
      ref: dbMod.ref,
      get: dbMod.get,
      set: dbMod.set,
      onValue: dbMod.onValue,
      runTransaction: dbMod.runTransaction,
    },
  };
  return cachedServices;
}
