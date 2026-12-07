// Configuraciones web de Firebase (no son secretas: viajan en el navegador).
// La usan la app (src/config/firebase.js) y los scripts de /scripts.

// Base REAL que usa el negocio (https://szsantafe.vercel.app). No cambiar.
export const produccion = {
  apiKey: "AIzaSyC7lrlO_jsy9NYFF9AvJ52Xl69xUmzWOno",
  authDomain: "sky-zone-pos.firebaseapp.com",
  projectId: "sky-zone-pos",
  storageBucket: "sky-zone-pos.firebasestorage.app",
  messagingSenderId: "403866081878",
  appId: "1:403866081878:web:af09faaf745a2d5e6bf9f7"
};

// Base de PRUEBAS (proyecto sky-zone-pos-pruebas). La usan `npm run dev` y las vistas previas de Vercel.
export const pruebas = {
  apiKey: "AIzaSyA6pxobwXNpD10Bd19ga5q4oLpCvL6vg5Y",
  authDomain: "sky-zone-pos-pruebas.firebaseapp.com",
  projectId: "sky-zone-pos-pruebas",
  storageBucket: "sky-zone-pos-pruebas.firebasestorage.app",
  messagingSenderId: "130683600551",
  appId: "1:130683600551:web:58cc7a15922f45d8b6a582"
};
