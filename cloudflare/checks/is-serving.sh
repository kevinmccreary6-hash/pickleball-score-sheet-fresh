#!/usr/bin/env bash
# Usage: is-serving.sh <site address> <page file>. Waits until the site serves exactly that page and has a passcode set.
set -u
want=$(sha256sum < "$2")
for _ in 1 2 3 4 5 6 7 8 9 10 11 12; do
  got=$(curl -fsS "$1/" | sha256sum) || got=""
  status=$(curl -fsS "$1/api/status") || status=""
  if [ "$got" = "$want" ] && [[ "$status" == *'"setup":true'* ]]; then
    echo "$1 is serving this version."
    exit 0
  fi
  sleep 10
done
echo "::error::Published, but $1 is not serving this version correctly."
exit 1
