#!/bin/bash
# motion graphics: one lane per model, starts when that model's truck (and its review) is over
R="$HOME/model-showdown-2026-12-12"; J=motion-graphics
for m in gpt-6.3-astra claude-fable-5.2 gemini-4-neon; do (
  T="$R/logs/blender-truck/$m"
  until [ -e "$T/review/result" ] || { [ -e "$T/result" ] && ! grep -q '^exit=0 ' "$T/result"; }; do
    pgrep -f "$R/(queue|truck-early|run|review)\.sh" >/dev/null || { echo "truck runners are gone, starting anyway"; break; }
    sleep 10
  done
  echo "start $(date +%T)"; "$R/run.sh" $m $J motion-graphics; "$R/review.sh" $m $J ) 2>&1 | sed "s/^/$J $m: /" & done
wait; python3 "$R/tools/build.py"; echo "motion done $(date +%T)"
