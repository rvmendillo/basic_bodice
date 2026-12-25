#!/usr/bin/env bash
# The app icon from the web's own (icons/icon-1024.png, rendered from icons/logo.svg): images live only in icons/, so the
# build copies it into the asset catalog (gitignored there).
set -euo pipefail
here="$(cd "$(dirname "$0")/.." && pwd)"
cp "$here/../icons/icon-1024.png" "$here/BodiceBlock/Assets.xcassets/AppIcon.appiconset/icon-1024.png"
