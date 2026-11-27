#!/usr/bin/env node
/**
 * Before Maestro: when the dev build talks to the backend (DATA_SOURCE=api in .env.development), make
 * sure the API is up and reset the DEVELOPMENT database to the demo data, so every run starts from the
 * same state (e.g. 04-new-number-registration needs a number that has no account yet).
 */
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const envFile = fs.readFileSync(path.join(__dirname, '..', '.env.development'), 'utf8');
const value = key => (envFile.match(new RegExp(`^${key}=(.*)$`, 'm')) ?? [])[1]?.trim();

if (value('DATA_SOURCE') !== 'api') {
  console.log('e2e: DATA_SOURCE=local, nothing to prepare');
  process.exit(0);
}
const api = value('API_BASE_URL');
fetch(`${api}/health`)
  .then(res => {
    if (!res.ok) throw new Error(`health ${res.status}`);
    console.log(`e2e: API up at ${api}; resetting the development database…`);
    execSync('npm run --silent db:reseed', { cwd: path.join(__dirname, '..', '..', 'backend'), stdio: 'inherit' });
  })
  .catch(error => {
    console.error(`e2e: the API at ${api} is not reachable (${error.message}). Start it: cd ../backend && npm run dev`);
    process.exit(1);
  });
