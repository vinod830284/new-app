#!/usr/bin/env node
/**
 * Minimal stand-in for the app-config backend used in development.
 * Edit config/app-config.json while the app is running to exercise force update,
 * soft update, feature flags and kill switches (the file is re-read per request).
 *
 *   npm run mock:config      (Android emulator: also run `npm run android:reverse`)
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = Number(process.env.PORT || 4000);
// The same file is bundled into the app as its offline default (one source of truth).
const CONFIG_FILE = path.join(__dirname, '..', 'config', 'app-config.json');

http
  .createServer((req, res) => {
    if (req.method === 'GET' && req.url && req.url.startsWith('/v1/app-config')) {
      try {
        const body = fs.readFileSync(CONFIG_FILE, 'utf8');
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        res.end(body);
      } catch (error) {
        res.writeHead(500, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ message: String(error) }));
      }
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ message: 'Not found' }));
  })
  .listen(PORT, () =>
    console.log(`app-config mock listening on http://localhost:${PORT}/v1/app-config`),
  );
