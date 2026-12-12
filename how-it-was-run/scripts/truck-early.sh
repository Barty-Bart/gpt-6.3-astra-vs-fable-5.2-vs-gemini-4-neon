#!/bin/bash
# start the truck on the two models that are idle; queue.sh skips them later
R="$HOME/model-showdown-2026-12-12"; for m in gpt-6.3-astra gemini-4-neon; do ( "$R/run.sh" $m blender-truck blender-truck; "$R/review.sh" $m blender-truck ) 2>&1 | sed "s/^/$m: /" & done; wait; echo "early trucks done $(date +%T)"
