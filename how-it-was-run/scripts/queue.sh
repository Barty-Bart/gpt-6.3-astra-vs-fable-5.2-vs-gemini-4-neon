#!/bin/bash
# one job at a time, the three models side by side
R="$HOME/model-showdown-2026-12-12"; B="python3 $R/tools/build.py"; MS="gpt-6.3-astra claude-fable-5.2 gemini-4-neon"
( while sleep 20; do $B; done ) & BP=$!; trap "kill $BP" EXIT
for jp in unslop-deck:unslop unslop-dashboard:unslop destruction-game:destruction-game blender-truck:blender-truck; do
  j=${jp%%:*}; p=${jp##*:}; echo "[$(date +%T)] start $j"
  PIDS=""; for m in $MS; do ( "$R/run.sh" $m $j $p 2>&1 | sed "s/^/$j $m: /"; case $j in destruction-game|blender-truck) "$R/review.sh" $m $j 2>&1 | sed "s/^/$j $m: /";; esac ) & PIDS="$PIDS $!"; done; wait $PIDS
done; $B; echo "[$(date +%T)] all done"
