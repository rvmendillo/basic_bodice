#!/usr/bin/env bash
# Publish _site/ (scripts/build-pages.mjs) as the gh-pages branch: one commit holding only the served files.
# Uses a separate index file, so the working tree and the current branch are left as they are.
set -euo pipefail
cd "$(dirname "$0")/.."
node scripts/build-pages.mjs
export GIT_INDEX_FILE="$PWD/.git/pages-index"
trap 'rm -f "$GIT_INDEX_FILE"' EXIT
git --work-tree=_site add -A .
tree=$(git write-tree)
commit=$(git -c user.name="${GIT_AUTHOR_NAME:-pages}" -c user.email="${GIT_AUTHOR_EMAIL:-pages@users.noreply.github.com}" commit-tree "$tree" -m "Publish $(git rev-parse --short HEAD)")
git push --force origin "$commit:refs/heads/gh-pages"
