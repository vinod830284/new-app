#!/usr/bin/env node
/**
 * Guards the "rebrand by editing ONE file" promise (run in `npm run validate` + CI):
 *  1. no file in src/ hard-codes brand values — they must come from core/config/brand.ts
 *  2. the iOS project is in sync with brand.config.json (otherwise: npm run brand:apply)
 */
const fs = require('fs');
const path = require('path');

const { ROOT, PBXPROJ, loadBrand, applyToPbxproj } = require('./lib/brand');

const brand = loadBrand();
const errors = [];

const needles = [
  brand.displayName,
  brand.legalName,
  brand.applicationId,
  brand.webHost,
  brand.supportEmail,
  `${brand.urlScheme}://`,
];
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(full);
    } else if (/\.(ts|tsx|js|json)$/.test(entry.name)) {
      const text = fs.readFileSync(full, 'utf8');
      for (const needle of needles) {
        if (text.includes(needle))
          errors.push(
            `${path.relative(
              ROOT,
              full,
            )} hard-codes "${needle}" — use \`brand\` from @/core/config/brand`,
          );
      }
    }
  }
}
walk(path.join(ROOT, 'src'));

const { changes } = applyToPbxproj(fs.readFileSync(PBXPROJ, 'utf8'), brand);
if (changes.length) {
  errors.push(
    `iOS project is out of sync with brand.config.json (${changes.join(
      ', ',
    )}) — run \`npm run brand:apply\``,
  );
}

if (errors.length) {
  console.error(`✖ Brand check failed:\n  - ${errors.join('\n  - ')}`);
  process.exit(1);
}
console.log('✔ Brand is defined only in brand.config.json and native projects are in sync');
