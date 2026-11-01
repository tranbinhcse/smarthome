#!/bin/sh
# Test Go và Python trên máy dựng, như scripts/test-on-hub.sh nhưng không Docker và dùng Python 3.13 của Debian 13.
# Chạy trong thư mục gốc repo trên máy dựng: os/tests/run-tests.sh
set -u
export PATH=/usr/local/go/bin:$PATH
rc=0
echo "== go vet + go test"
go vet ./... && go test ./... || rc=1
for d in tuya-bridge scripts voiced; do
  [ -d "$d" ] && ls "$d"/test_*.py >/dev/null 2>&1 || continue
  req="$d/requirements-test.txt"; [ -f "$req" ] || req="$d/requirements.txt"
  venv=$HOME/.venvs/test-$d
  echo "-- $d ($(python3 --version))"
  [ -x "$venv/bin/python" ] || python3 -m venv "$venv"
  "$venv/bin/pip" install -q --disable-pip-version-check pyyaml ${req:+$([ -f "$req" ] && echo "-r $req")} || { rc=1; continue; }
  (cd "$d" && "$venv/bin/python" -m unittest discover -q) || rc=1
done
exit $rc
