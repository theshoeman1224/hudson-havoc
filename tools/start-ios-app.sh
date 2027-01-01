#!/bin/bash
# Starts the app in an iPhone simulator and takes two screenshots. Fails if the app does not keep running.
# Usage: tools/start-ios-app.sh app/App.app screenshots [again]
set -ex -o pipefail
app=$1
screenshots=$2
# macOS has no `timeout`. The limits are well above the slowest good run, where installing took 202 s and launching 120 s.
within() { perl -e 'alarm shift; exec @ARGV or die' "$@"; }

sdk=$(within 60 xcrun --sdk iphonesimulator --show-sdk-version)
device=$(within 120 xcrun simctl list devices available --json |
  python3 "$(dirname "$0")/first-iphone.py" "$sdk")
if [ "${3:-}" = again ]; then
  # Nothing may be left of the attempt that froze.
  within 60 xcrun simctl shutdown "$device" || true
  within 60 xcrun simctl erase "$device"
fi
within 240 xcrun simctl bootstatus "$device" -b
within 300 xcrun simctl install "$device" "$app"
mkdir -p "$screenshots"
within 200 xcrun simctl launch "$device" app.hudsonhavoc.game
sleep 15
within 150 xcrun simctl io "$device" screenshot "$screenshots/1.png"
sleep 10
within 150 xcrun simctl io "$device" screenshot "$screenshots/2.png"
# Fails if the app is no longer running.
within 60 xcrun simctl spawn "$device" launchctl list | grep app.hudsonhavoc.game
