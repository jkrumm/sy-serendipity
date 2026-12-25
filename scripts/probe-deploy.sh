#!/usr/bin/env bash
# Fails a deploy whose pages, request function or secrets do not answer.
# The POST carries no address, so no mail is sent: 422 proves the function runs with its gateway key.
set -euo pipefail

base="${1:-https://sy-serendipity.org}"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT

# probe <path> <expected status> [curl args...]
probe() {
  local path="$1" expected="$2" status attempt
  shift 2
  for attempt in 1 2 3 4 5; do
    status="$(curl -sS -o "$body" -w '%{http_code}' --max-time 20 "$@" "$base$path")" || true
    if [[ "$status" == "$expected" ]]; then
      echo "ok $path $status"
      return 0
    fi
    echo "attempt $attempt: $path answered $status, expected $expected"
    if ((attempt < 5)); then sleep 10; fi
  done
  return 1
}

probe / 200
probe /api/request 422 -X POST -H 'Content-Type: application/json' -d '{}'
probe /admin/login/ 200
if grep -q 'not set up yet' "$body"; then
  echo 'the admin login is not configured (ADMIN_PASSWORD, ADMIN_SESSION_SECRET)'
  exit 1
fi
