#!/bin/bash
# Round 5 shortened: same wrap-up message to all three, in their own sessions
for v in $(env | grep -oE "^(CLAUDE|ANTHROPIC|CODEX|GEMINI)[A-Z_0-9]*"); do unset "$v"; done
R="$HOME/model-showdown-2026-12-12"; P="$(cat "$R/prompts/wrap.txt")"
for M in gpt-6.3-astra claude-fable-5.2 gemini-4-neon; do (
  A="$R/logs/reverse-engineer/$M"; W="$A/wrap"; mkdir -p "$W" "$A/review"; [ -e "$A/review/result" ] && mv "$A/review/result" "$A/review/result-stopped"
  ID=$(python3 -I -c '
import json,sys
for l in open(sys.argv[1]):
    try: d=json.loads(l)
    except ValueError: continue
    i=d.get("thread_id") or d.get("session_id") or d.get("conversation_id")
    if i: print(i); break' "$A/events.jsonl")
  export TMPDIR="/private/tmp/ms-${M:0:2}-rever"; mkdir -p "$TMPDIR"; cd "$R/runs/$M/reverse-engineer" || exit 1; T=$(date +%s)
  case $M in
   gpt-6.3-astra) CODEX_HOME="$R/codex-home" /Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex exec resume "$ID" "$P" --skip-git-repo-check --json -m gpt-6.3-astra -c model_reasoning_effort=high -c 'approvals_reviewer="auto_review"' -c sandbox_workspace_write.network_access=true -c 'sandbox_mode="workspace-write"' ;;
   claude-fable-5.2) "$HOME/.local/bin/claude" -p "$P" --resume "$ID" --safe-mode --strict-mcp-config --model claude-fable-5-2 --effort high --permission-mode auto --output-format stream-json --verbose ;;
   gemini-4-neon) HOME="$R/gemini-home" "$HOME/.local/bin/agy" -p "$P" --conversation "$ID" --model gemini-4-neon-high --mode auto --output-format stream-json ;;
  esac </dev/null >"$W/events.jsonl" 2>"$W/stderr.txt"
  echo "exit=$? wrap-up took $(( $(date +%s)-T ))s" | tee "$A/review/result" | sed "s/^/$M: /" ) & done
wait; echo "round 5 wrap-up done $(date +%T)"
