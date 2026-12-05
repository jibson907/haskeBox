/*
 * Where the app finds the Haske API: the deployed backend.
 *
 * - Hosted as plain files (Vercel, Netlify, GitHub Pages, VS Code Live Server ...): the app calls this address directly.
 * - Served by this folder's server.js (npm start / npm run dev): server.js answers this file itself with apiBase ''
 *   and forwards /api to its BACKEND_URL instead (so a local backend can be used while developing).
 * - The admin dashboard always uses its own address (its sign-in cookie cannot go to another site).
 */
window.HASKE_CONFIG = {
  apiBase: 'https://haske-backend.vercel.app',
};
