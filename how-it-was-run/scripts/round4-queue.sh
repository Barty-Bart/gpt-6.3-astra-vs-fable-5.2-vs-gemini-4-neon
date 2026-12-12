#!/bin/bash
# Round 4, 4B, 4C: one lane per model, never two jobs at once for the same model. Fable's keypad run comes last.
R="$HOME/model-showdown-2026-12-12"; fin(){ [ -e "$1/review/result" ] || { [ -e "$1/result" ] && ! grep -q '^exit=0 ' "$1/result"; }; }
for m in gpt-6.3-astra claude-fable-5.2 gemini-4-neon; do (
  w=motion-graphics; [ $m = claude-fable-5.2 ] && w=blender-truck
  until fin "$R/logs/$w/$m"; do sleep 10; done
  jobs="backend-explainer cables-documentary stick-figure-short"; [ $m = claude-fable-5.2 ] && jobs="$jobs motion-graphics"
  for j in $jobs; do echo "$j start $(date +%T)"; "$R/run.sh" $m $j $j; "$R/review.sh" $m $j; done ) 2>&1 | sed "s/^/$m: /" & done
wait; python3 "$R/tools/build.py"; echo "round 4 done $(date +%T)"
