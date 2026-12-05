# frontend

The Haske Movement Box app people use (WhatsApp-style voice chat) and the admin dashboard. Plain HTML, CSS and
JavaScript: no build step and no npm packages. It never contains API keys.

```
frontend/
  server.js        serves the files below and forwards /api/... and /health to the backend (BACKEND_URL)
  package.json     npm start / npm run dev
  .env.example     PORT (3000) and BACKEND_URL (default https://haske-backend.vercel.app)
  vercel.json      on Vercel (static hosting): forwards /api and /health to the backend, same as server.js
  index.html       the chat app
  css/styles.css   look and layout (APM colours)
  js/config.js     where the API is (empty = same address, via server.js)
  js/app.js        chat, microphone, voice-note playback
  js/i18n.js       every on-screen text in English, Hausa and Fulfulde
  js/fallbacks.js  saved answers used when the AI cannot be reached
  admin/           the admin dashboard (/admin/)
  images/          APM logo, Haske & Glah picture, crowd background
```

Run it: `npm start` (or `npm run dev` to restart on changes), with the backend running, then open
http://localhost:3000. Only the files listed above are served; `server.js`, `package.json` and `.env` never are.

Hosting it elsewhere: run `server.js` anywhere Node runs and set `BACKEND_URL`. To host the files on a static host
instead, forward `/api/*` to the backend there (for example a Netlify/Vercel rewrite), so the admin sign-in keeps
working on one address.
