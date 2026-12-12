#!/bin/bash
# usage: review.sh <model> <job> : one identical review pass, resuming that job's own session
set -u
for v in $(env | grep -oE "^(CLAUDE|ANTHROPIC|CODEX|GEMINI)[A-Z_0-9]*"); do unset "$v"; done
R="$HOME/model-showdown-2026-12-12"; M=$1; J=$2; P="$(cat "$R/prompts/review.txt")"; A="$R/logs/$J/$M"; L="$A/review"
grep -q '^exit=0 ' "$A/result" 2>/dev/null || { echo "attempt 1 did not finish cleanly, review skipped"; exit 1; }
[ -e "$L/events.jsonl" ] && { echo "review already run"; exit 1; }
mkdir -p "$L"; cp -Rc "$R/runs/$M/$J" "$A/attempt-1"   # keep attempt 1 for the side-by-side
ID=$(python3 -I - "$A/events.jsonl" <<'P'
import json,sys
for l in open(sys.argv[1]):
    try: d=json.loads(l)
    except ValueError: continue
    i=d.get('thread_id') or d.get('session_id') or d.get('conversation_id')
    if i: print(i); break
P
)
[ -n "$ID" ] || { echo "no session id"; exit 1; }
cd "$R/runs/$M/$J" || exit 1; date -u +%FT%TZ > "$L/started"; T=$(date +%s)
case $M in
 gpt-6.3-astra) CODEX_HOME="$R/codex-home" /Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex exec resume "$ID" "$P" --skip-git-repo-check --json -m gpt-6.3-astra -c model_reasoning_effort=high -c 'approvals_reviewer="auto_review"' -c sandbox_workspace_write.network_access=true -c 'sandbox_mode="workspace-write"' ;;
 claude-fable-5.2) "$HOME/.local/bin/claude" -p "$P" --resume "$ID" --safe-mode --strict-mcp-config --model claude-fable-5-2 --effort high --permission-mode auto --output-format stream-json --verbose ;;
 gemini-4-neon) HOME="$R/gemini-home" "$HOME/.local/bin/agy" -p "$P" --conversation "$ID" --model gemini-4-neon-high --mode auto --output-format stream-json ;;
esac </dev/null >"$L/events.jsonl" 2>"$L/stderr.txt"
echo "review exit=$? seconds=$(( $(date +%s)-T ))" | tee "$L/result"
