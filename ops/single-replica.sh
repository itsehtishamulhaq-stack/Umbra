#!/usr/bin/env bash
set -euo pipefail
# Run inside a disposable copy. Stop west before the second warm-up.
sed -e '/^export UMBRA_NATIVE_PIPE=/,/^wait "\$load"$/c\stamp west_stop\nkill "$westpid"; wait "$westpid" || true\nstamp west_stopped\nUMBRA_BENCH=yes node ops/load.js\nmv evidence/healthy.json evidence/interrupted.json' -e '/^stamp healthy_done/a cp evidence/healthy.json "$tmp/healthy-original.json"' -e '/^stamp interrupted_done/a cp "$tmp/healthy-original.json" evidence/healthy.json' ops/native-drill.sh | bash
