#!/bin/bash
# parallel.sh job... : every model on every job at once, own folder, own session, own temp folder; then that run's review pass
R="$HOME/model-showdown-2026-12-12"
for j in "$@"; do for m in gpt-6.3-astra claude-fable-5.2 gemini-4-neon; do (
  L="$R/logs/$j/$m"; export TMPDIR="/private/tmp/ms-${m:0:2}-${j:0:5}"; mkdir -p "$TMPDIR"
  if [ -e "$L/started" ]; then echo "already going, waiting for it"; until [ -e "$L/result" ]; do sleep 5; done
  else echo "start $(date +%T)"; "$R/run.sh" $m $j $j; fi
  "$R/review.sh" $m $j ) 2>&1 | sed "s/^/$j $m: /" & sleep 2
done; done; wait; python3 "$R/tools/build.py"; echo "parallel done $(date +%T)"
