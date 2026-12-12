#!/bin/bash
R="$HOME/model-showdown-2026-12-12"; m=claude-fable-5.2; until [ -e "$R/logs/blender-truck/$m/review/result" ]; do sleep 10; done
export TMPDIR=/private/tmp/ms-cl-motio; mkdir -p "$TMPDIR"; "$R/run.sh" $m motion-graphics motion-graphics; "$R/review.sh" $m motion-graphics; echo "keypad done $(date +%T)"
