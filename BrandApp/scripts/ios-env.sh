#!/bin/sh
# react-native-config (iOS) gives a MACHINE-WIDE /tmp/envfile priority over this project's ENVFILE
# mapping. Other projects on the same Mac write that file from their scheme pre-actions, which can
# silently compile the wrong environment into BrandApp (it happened: a Debug build got .env.staging).
#
#   ios-env.sh select   – BrandApp scheme pre-action: write OUR env file name to /tmp/envfile
#   ios-env.sh verify   – app-target build phase: fail if the generated config has the wrong APP_ENV
#
# Expected env file: $ENVFILE if exported (e.g. `ENVFILE=.env.staging npm run ios:staging`),
# otherwise Debug → .env.development, any other configuration → .env.production.
set -eu

ROOT="${SRCROOT:?SRCROOT is not set (run from Xcode)}/.."
if [ -n "${ENVFILE:-}" ]; then
  FILE="$ENVFILE"
elif [ "${CONFIGURATION:-Debug}" = "Debug" ]; then
  FILE=".env.development"
else
  FILE=".env.production"
fi

case "${1:-}" in
  select)
    echo "$FILE" > /tmp/envfile
    echo "react-native-config: selected $FILE for ${CONFIGURATION:-Debug}"
    ;;
  verify)
    WANT=$(sed -n 's/^APP_ENV=\([A-Za-z]*\).*/\1/p' "$ROOT/$FILE" | head -1)
    GENERATED="$ROOT/node_modules/react-native-config/ios/ReactNativeConfig/GeneratedDotEnv.m"
    GOT=$(sed -n 's/.*@"APP_ENV":@"\([^"]*\)".*/\1/p' "$GENERATED" | head -1)
    if [ -z "$WANT" ] || [ "$WANT" != "$GOT" ]; then
      echo "error: Wrong environment compiled: expected APP_ENV=${WANT:-?} from $FILE for ${CONFIGURATION:-Debug}, but react-native-config generated APP_ENV=${GOT:-?}."
      if [ -f /tmp/envfile ]; then
        echo "error: /tmp/envfile contains '$(cat /tmp/envfile)' and overrides ENVFILE. Build with the BrandApp scheme (its pre-action fixes this) or run: echo $FILE > /tmp/envfile"
      fi
      exit 1
    fi
    echo "react-native-config environment OK: APP_ENV=$GOT ($FILE, ${CONFIGURATION:-Debug})"
    ;;
  *)
    echo "usage: ios-env.sh select|verify" >&2
    exit 2
    ;;
esac
