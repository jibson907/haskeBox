/*
 * Where the app finds the Haske API.
 * Leave apiBase empty (the default): the frontend server (server.js) forwards /api to the backend, so the app and the
 * API share one address. Only set it when the frontend is hosted as plain files somewhere else and the backend allows
 * that address in FRONTEND_ORIGIN (the admin dashboard then still needs the same-address set-up).
 */
window.HASKE_CONFIG = {
  apiBase: '',
};
