#!/usr/bin/env bash
# MediaPipe Tasks for iOS (Google, Apache-2.0): the face landmarker and the hair segmenter of Match my face (story 9.7).
# Fetches the official CocoaPods release (the version and its SHA-256 pinned), unpacks it to ios/Vendor (git-ignored,
# never committed): the two static xcframeworks and the graph libraries that ios/project.yml force-loads.
set -euo pipefail
cd "$(dirname "$0")/.."
VERSION=0.10.35
COMMON_URL="https://dl.google.com/cpdc/20260427-204214/MediaPipeTasksCommon-$VERSION.tar.gz"
COMMON_SHA=ef48a322323966b8bc34ec1fac41fe27cb6dd515a0416649b285946ac3107950
VISION_URL="https://dl.google.com/cpdc/20260427-204221/MediaPipeTasksVision-$VERSION.tar.gz"
VISION_SHA=b6a6f5f96b9bd3d617b0af69f84bb9ac17f0410117497711954aee2acf4ba25e

if [ -f Vendor/.version ] && [ "$(cat Vendor/.version)" = "$VERSION" ]; then echo "MediaPipe $VERSION already in ios/Vendor"; exit 0; fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
fetch() { # url sha file
  curl -fsSL --retry 4 -o "$tmp/$3" "$1"
  echo "$2  $tmp/$3" | shasum -a 256 -c -
}
fetch "$COMMON_URL" "$COMMON_SHA" common.tar.gz
fetch "$VISION_URL" "$VISION_SHA" vision.tar.gz
rm -rf Vendor && mkdir -p Vendor "$tmp/c" "$tmp/v"
tar -xzf "$tmp/common.tar.gz" -C "$tmp/c" && tar -xzf "$tmp/vision.tar.gz" -C "$tmp/v"
mv "$tmp/c/frameworks/MediaPipeTasksCommon.xcframework" "$tmp/c/frameworks/graph_libraries" Vendor/
mv "$tmp/v/frameworks/MediaPipeTasksVision.xcframework" Vendor/
cp "$tmp/c/LICENSE" Vendor/MediaPipe-LICENSE
echo "$VERSION" > Vendor/.version
ls Vendor
