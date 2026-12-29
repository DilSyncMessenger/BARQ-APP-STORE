import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { getFunctions, type Functions } from "firebase/functions";
import { getStorage, type FirebaseStorage } from "firebase/storage";

const apiKey = import.meta.env.VITE_FIREBASE_API_KEY;
const projectId =
  import.meta.env.VITE_FIREBASE_PROJECT_ID || "ai-studio-applet-webapp-60e13";
const authDomain =
  import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`;
const storageBucket =
  import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ||
  "ai-studio-applet-webapp-60e13.firebasestorage.app";
const messagingSenderId =
  import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "157034780311";
const appId = import.meta.env.VITE_FIREBASE_APP_ID || "";
export const FIRESTORE_DATABASE_ID =
  import.meta.env.VITE_FIRESTORE_DATABASE_ID ||
  "ai-studio-android-barqapps-478da2c6-da8d-4aea-b2a5-0d69ed8a5603";
const functionsRegion =
  import.meta.env.VITE_FIREBASE_FUNCTIONS_REGION || "us-central1";

export const isFirebaseConfigured = Boolean(apiKey && appId);
export const isBlazeEnabled =
  import.meta.env.VITE_ENABLE_BLAZE_FEATURES === "true";

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let functions: Functions | null = null;
let storage: FirebaseStorage | null = null;

if (isFirebaseConfigured) {
  app = initializeApp({
    apiKey,
    authDomain,
    projectId,
    storageBucket,
    messagingSenderId,
    appId,
  });
  auth = getAuth(app);
  db = getFirestore(app, FIRESTORE_DATABASE_ID);
  functions = getFunctions(app, functionsRegion);
  storage = getStorage(app);
}

export { app, auth, db, functions, storage };
