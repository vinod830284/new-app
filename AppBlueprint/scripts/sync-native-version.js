#!/usr/bin/env node
/**
 * package.json "version" is the single source of truth for the marketing version.
 * Android reads it directly in android/app/build.gradle. This script writes it to
 * the iOS project (MARKETING_VERSION) and optionally sets the iOS build number.
 *
 *   node scripts/sync-native-version.js [buildNumber]
 */
const fs = require('fs');
const path = require('path');

const { version } = require('../package.json');
const buildNumber = process.argv[2];
const pbxproj = path.join(__dirname, '..', 'ios', 'AppBlueprint.xcodeproj', 'project.pbxproj');

if (!/^\d+\.\d+\.\d+$/.test(version)) {
  console.error(`✖ package.json version "${version}" must be MAJOR.MINOR.PATCH`);
  process.exit(1);
}
if (buildNumber !== undefined && !/^\d+$/.test(buildNumber)) {
  console.error(`✖ build number "${buildNumber}" must be an integer`);
  process.exit(1);
}

let contents = fs.readFileSync(pbxproj, 'utf8');
contents = contents.replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`);
if (buildNumber) {
  contents = contents.replace(
    /CURRENT_PROJECT_VERSION = [^;]+;/g,
    `CURRENT_PROJECT_VERSION = ${buildNumber};`,
  );
}
fs.writeFileSync(pbxproj, contents);
console.log(
  `✔ iOS MARKETING_VERSION=${version}${
    buildNumber ? ` CURRENT_PROJECT_VERSION=${buildNumber}` : ''
  }`,
);
