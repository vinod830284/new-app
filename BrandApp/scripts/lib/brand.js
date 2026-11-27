/**
 * Shared brand logic for Node scripts. Per-environment rules MUST mirror
 * src/core/config/brand.ts and android/app/build.gradle.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..');
const PBXPROJ = path.join(ROOT, 'ios', 'BrandApp.xcodeproj', 'project.pbxproj');

function loadBrand() {
  return JSON.parse(fs.readFileSync(path.join(ROOT, 'brand.config.json'), 'utf8'));
}

function identity(brand, suffix) {
  return {
    bundleId: suffix ? `${brand.applicationId}.${suffix}` : brand.applicationId,
    displayName: suffix
      ? `${brand.displayName} ${suffix[0].toUpperCase()}${suffix.slice(1)}`
      : brand.displayName,
    urlScheme: suffix ? `${brand.urlScheme}-${suffix}` : brand.urlScheme,
  };
}

/** iOS build configuration → environment (Debug = development, Release = production). */
const IOS_CONFIGURATION_SUFFIX = { Debug: 'dev', Release: '' };

function expectedIosSettings(brand, configurationName) {
  const suffix = IOS_CONFIGURATION_SUFFIX[configurationName] ?? 'dev';
  const id = identity(brand, suffix);
  return {
    PRODUCT_BUNDLE_IDENTIFIER: id.bundleId,
    APP_DISPLAY_NAME: id.displayName,
    APP_URL_SCHEME: id.urlScheme,
  };
}

const CONFIG_BLOCK =
  /(\t\t[0-9A-F]{24} \/\* ([^*]+) \*\/ = \{\n\t\t\tisa = XCBuildConfiguration;\n(?:\t\t\t[^\n]*\n)*?\t\t\tbuildSettings = \{\n)([\s\S]*?)(\n\t\t\t\};)/g;

/** Same quoting rule Xcode/CocoaPods use, so `pod install` never causes a diff. */
function quote(value) {
  return /^[A-Za-z0-9_./]+$/.test(value) ? value : `"${value.replace(/"/g, '\\"')}"`;
}

function unquote(raw) {
  const trimmed = raw.trim();
  return trimmed.startsWith('"') && trimmed.endsWith('"')
    ? trimmed.slice(1, -1).replace(/\\"/g, '"')
    : trimmed;
}

/** Returns { contents, changes } with the app target's configurations rewritten. */
function applyToPbxproj(contents, brand) {
  const changes = [];
  const seen = [];
  const next = contents.replace(CONFIG_BLOCK, (match, head, name, body, tail) => {
    if (!body.includes('PRODUCT_BUNDLE_IDENTIFIER')) {
      return match; // project-level configuration, not the app target
    }
    seen.push(name.trim());
    let updated = body;
    for (const [key, value] of Object.entries(expectedIosSettings(brand, name.trim()))) {
      const line = `\t\t\t\t${key} = ${quote(value)};`;
      const existing = new RegExp(`\\t\\t\\t\\t${key} = ([^\\n]*);`);
      const found = existing.exec(updated);
      if (!found) {
        changes.push(`${name.trim()}: ${key}`);
        updated = `${updated}\n${line}`;
      } else if (unquote(found[1]) !== value) {
        // Compare values, not formatting: CocoaPods re-serialises the file.
        changes.push(`${name.trim()}: ${key}`);
        updated = updated.replace(existing, line);
      }
    }
    return head + updated + tail;
  });
  // Never report "in sync" because nothing matched: both app configurations must be found.
  for (const required of Object.keys(IOS_CONFIGURATION_SUFFIX)) {
    if (!seen.includes(required)) {
      throw new Error(`iOS app target configuration "${required}" not found in ${PBXPROJ}`);
    }
  }
  return { contents: next, changes };
}

module.exports = { ROOT, PBXPROJ, loadBrand, identity, applyToPbxproj };
