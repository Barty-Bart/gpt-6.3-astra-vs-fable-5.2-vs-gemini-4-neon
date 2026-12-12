#!/bin/bash
# usage: run.sh <gpt-6.3-astra|claude-fable-5.2|gemini-4-neon> <job> <prompt-name>
# One fresh session, high effort, auto-reviewed permissions, run inside the job's own folder.
set -u
# do not inherit anything from the app session that launches this
for v in $(env | grep -oE "^(CLAUDE|ANTHROPIC|CODEX|GEMINI)[A-Z_0-9]*"); do unset "$v"; done
R="$HOME/model-showdown-2026-12-12"; M=$1; J=$2; P="$(cat "$R/prompts/$3.txt")"
L="$R/logs/$J/$M"; mkdir -p "$L"
[ -e "$L/events.jsonl" ] && { echo "already run: $M $J"; exit 1; }
cd "$R/runs/$M/$J" || exit 1
date -u +%FT%TZ > "$L/started"; T=$(date +%s)
case $M in
 gpt-6.3-astra) CODEX_HOME="$R/codex-home" /Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex exec --skip-git-repo-check --json -m gpt-6.3-astra -c model_reasoning_effort=high -c 'approvals_reviewer="auto_review"' -c sandbox_workspace_write.network_access=true -s workspace-write "$P" ;;
 claude-fable-5.2) "$HOME/.local/bin/claude" -p "$P" --safe-mode --strict-mcp-config --model claude-fable-5-2 --effort high --permission-mode auto --output-format stream-json --verbose ;;
 gemini-4-neon) HOME="$R/gemini-home" "$HOME/.local/bin/agy" -p "$P" --new-project --model gemini-4-neon-high --mode auto --output-format stream-json ;;
 *) echo "unknown model"; exit 1 ;;
esac </dev/null >"$L/events.jsonl" 2>"$L/stderr.txt"
echo "exit=$? seconds=$(( $(date +%s)-T ))" | tee "$L/result"
