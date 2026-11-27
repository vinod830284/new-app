#!/usr/bin/env node
/**
 * Applies brand.config.json to the iOS project (bundle ids, display names, URL schemes
 * per build configuration). Android and the JS app read brand.config.json directly.
 *
 *   npm run brand:apply
 */
const fs = require('fs');

const { PBXPROJ, loadBrand, applyToPbxproj } = require('./lib/brand');

const brand = loadBrand();
const { contents, changes } = applyToPbxproj(fs.readFileSync(PBXPROJ, 'utf8'), brand);
fs.writeFileSync(PBXPROJ, contents);
console.log(
  changes.length
    ? `✔ iOS updated from brand.config.json:\n  - ${changes.join('\n  - ')}`
    : '✔ iOS already matches brand.config.json',
);
