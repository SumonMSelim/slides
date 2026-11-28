#!/bin/sh
# Checks version.sh and build.sh inside a throwaway folder.
set -eu

root="$(cd "$(dirname "$0")" && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

fail() { echo "FAIL: $*" >&2; exit 1; }
has() { grep -qF -- "$1" "$2" || fail "$2 is missing: $1"; }
exists() { [ -e "$1" ] || fail "$1 was not built"; }
absent() { [ ! -e "$1" ] || fail "$1 should not be built"; }

# version.sh bumps the highest tag, sorted by number and not by text
repo="$tmp/repo"
git init -q "$repo"
git -C "$repo" -c user.name=Test -c user.email=test@example.com commit -q --allow-empty -m init
next_version() { # <tags> <bump> <expected>
  git -C "$repo" tag -l | xargs -r git -C "$repo" tag -d >/dev/null
  for tag in $1; do git -C "$repo" tag "$tag"; done
  got="$(cd "$repo" && sh "$root/version.sh" "$2")"
  [ "$got" = "$3" ] || fail "version.sh $2 with tags [$1] gave $got, expected $3"
}
next_version '' patch v0.0.1
next_version '' major v1.0.0
next_version 'v1.2.3' patch v1.2.4
next_version 'v1.2.3 v1.10.0' minor v1.11.0
next_version 'v1.9.0 v1.10.0 v2.0.0' patch v2.0.1
next_version 'v1.2.3 v2.0.0 v3 notes' patch v2.0.1

# build.sh copies decks only, stamps the version and leaves the source alone
site="$tmp/site"
mkdir -p "$site/deck/img" "$site/plain" "$site/notes"
printf '%s\n' "<script>" "const VERSION = 'dev';" "</script>" > "$site/deck/index.html"
echo logo > "$site/deck/logo.svg"
echo photo > "$site/deck/img/photo.jpg"
echo '<p>no version here</p>' > "$site/plain/index.html"
echo text > "$site/notes/text.md"
echo text > "$site/readme.txt"
(cd "$site" && PUBLIC_VERSION=v1.2.3 sh "$root/build.sh")
has "const VERSION = 'v1.2.3';" "$site/_site/deck/index.html"
has "const VERSION = 'dev';" "$site/deck/index.html"
exists "$site/_site/deck/logo.svg"
exists "$site/_site/deck/img/photo.jpg"
cmp -s "$site/plain/index.html" "$site/_site/plain/index.html" || fail "deck without a version line was changed"
absent "$site/_site/notes"
absent "$site/_site/readme.txt"

# without PUBLIC_VERSION the deck keeps dev
(cd "$site" && sh "$root/build.sh")
has "const VERSION = 'dev';" "$site/_site/deck/index.html"

echo "All checks passed."
