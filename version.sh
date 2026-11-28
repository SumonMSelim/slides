#!/bin/sh
# Prints the next version from the git tags, e.g. v1.2.4.
# Usage: version.sh [patch|minor|major]
set -eu

last="$(git tag --sort=-v:refname --list 'v*.*.*' | head -n 1)"
IFS=. read -r major minor patch <<EOF
${last#v}
EOF
major=${major:-0} minor=${minor:-0} patch=${patch:-0}

case "${1:-patch}" in
  major) major=$((major + 1)); minor=0; patch=0 ;;
  minor) minor=$((minor + 1)); patch=0 ;;
  *) patch=$((patch + 1)) ;;
esac

echo "v$major.$minor.$patch"
