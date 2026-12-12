#!/bin/bash
# resume.sh <model> <job> <build|review> : pick up an interrupted run in its own session. Same neutral message for every model.
set -u
for v in $(env | grep -oE "^(CLAUDE|ANTHROPIC|CODEX|GEMINI)[A-Z_0-9]*"); do unset "$v"; done
R="$HOME/model-showdown-2026-12-12"; M=$1; J=$2; K=$3; A="$R/logs/$J/$M"; L="$A"; [ $K = review ] && L="$A/review"
grep -q 'exit=0 ' "$L/result" 2>/dev/null && { echo "already finished"; exit 1; }
n=1; while [ -e "$L/continue-$n" ]; do n=$((n+1)); done; C="$L/continue-$n"; mkdir -p "$C"
[ -e "$L/result" ] && mv "$L/result" "$C/result-before"
P="$(cat "$R/prompts/continue.txt")"
ID=$(python3 -I -c '
import json,sys
for l in open(sys.argv[1]):
    try: d=json.loads(l)
    except ValueError: continue
    i=d.get("thread_id") or d.get("session_id") or d.get("conversation_id")
    if i: print(i); break' "$A/events.jsonl")
[ -n "$ID" ] || { echo "no session id"; exit 1; }
export TMPDIR="/private/tmp/ms-${M:0:2}-${J:0:5}"; mkdir -p "$TMPDIR"
cd "$R/runs/$M/$J" || exit 1; date -u +%FT%TZ > "$C/started"; T=$(date +%s)
case $M in
 gpt-6.3-astra) CODEX_HOME="$R/codex-home" /Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex exec resume "$ID" "$P" --skip-git-repo-check --json -m gpt-6.3-astra -c model_reasoning_effort=high -c 'approvals_reviewer="auto_review"' -c sandbox_workspace_write.network_access=true -c 'sandbox_mode="workspace-write"' ;;
 claude-fable-5.2) "$HOME/.local/bin/claude" -p "$P" --resume "$ID" --safe-mode --strict-mcp-config --model claude-fable-5-2 --effort high --permission-mode auto --output-format stream-json --verbose ;;
 gemini-4-neon) HOME="$R/gemini-home" "$HOME/.local/bin/agy" -p "$P" --conversation "$ID" --model gemini-4-neon-high --mode auto --output-format stream-json ;;
esac </dev/null >"$C/events.jsonl" 2>"$C/stderr.txt"
X=$?; pre=""; [ $K = review ] && pre="review "
echo "${pre}exit=$X seconds=$(( $(date +%s)-T )) resumed" | tee "$L/result"
[ $X = 0 ] && [ $K = build ] && "$R/review.sh" "$M" "$J"
