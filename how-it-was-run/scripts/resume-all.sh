#!/bin/bash
R="$HOME/model-showdown-2026-12-12"
go(){ "$R/resume.sh" "$@" 2>&1 | sed "s/^/$2 $1 $3: /" & sleep 2; }
go claude-fable-5.2 stick-figure-short review
go claude-fable-5.2 cables-documentary review
go claude-fable-5.2 motion-graphics build
for m in gpt-6.3-astra claude-fable-5.2 gemini-4-neon; do go $m reverse-engineer build; done
wait; python3 "$R/tools/build.py"; echo "resumed runs done $(date +%T)"
