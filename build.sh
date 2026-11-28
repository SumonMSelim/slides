#!/bin/sh
# Copies every deck (a top-level folder with an index.html) into _site/ and
# stamps the version into it. PUBLIC_VERSION defaults to dev.
set -eu

version="${PUBLIC_VERSION:-dev}"

rm -rf _site
for deck in */; do
  [ -f "$deck/index.html" ] || continue
  mkdir -p "_site/$deck"
  cp -R "$deck/." "_site/$deck/"
  sed "s/^const VERSION = .*;$/const VERSION = '$version';/" \
    "$deck/index.html" > "_site/$deck/index.html"
done
