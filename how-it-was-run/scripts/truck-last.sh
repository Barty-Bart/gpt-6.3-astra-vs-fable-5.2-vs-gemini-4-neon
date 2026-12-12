#!/bin/bash
R="$HOME/model-showdown-2026-12-12"; m=claude-fable-5.2; until [ -e "$R/logs/blender-truck/$m/review/result" ]; do sleep 10; done; cat "$R/logs/blender-truck/$m/review/result"; "$R/truck-render.sh" $m
