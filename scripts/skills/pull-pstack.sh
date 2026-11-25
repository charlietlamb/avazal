#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
REF="${1:-main}"
PSTACK="$ROOT/.agents/pstack"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

git clone --quiet --depth 1 --branch "$REF" https://github.com/cursor/plugins.git "$TMP/plugins"
SHA="$(git -C "$TMP/plugins" rev-parse HEAD)"

for dir in "$ROOT/.agents/skills" "$ROOT/.claude/skills" "$ROOT/.claude/agents"; do
  mkdir -p "$dir"
  find "$dir" -maxdepth 1 -type l | while read -r link; do
    target="$(readlink "$link")"
    case "$target" in
      ../pstack/* | ../../.agents/pstack/*) rm "$link" ;;
      ../../.agents/skills/*) [ -e "$link" ] || rm "$link" ;;
    esac
  done
done

rm -rf "$PSTACK"
cp -R "$TMP/plugins/harness/pstack/claude-code" "$PSTACK"
rm -rf "$PSTACK/.claude-plugin"
printf 'cursor/plugins@%s\n' "$SHA" > "$PSTACK/SOURCE"

for skill in "$PSTACK"/skills/*/; do
  name="$(basename "$skill")"
  if [ -e "$ROOT/.agents/skills/$name" ] || [ -e "$ROOT/.claude/skills/$name" ]; then
    echo "skip $name: a repo skill already uses that name" >&2
    continue
  fi
  ln -s "../pstack/skills/$name" "$ROOT/.agents/skills/$name"
  ln -s "../../.agents/skills/$name" "$ROOT/.claude/skills/$name"
done

for agent in "$PSTACK"/agents/*.md; do
  ln -sf "../../.agents/pstack/agents/$(basename "$agent")" "$ROOT/.claude/agents/$(basename "$agent")"
done

echo "pstack $(sed -n 's/.*"version": "\([^"]*\)".*/\1/p' "$PSTACK/plugin.json") from cursor/plugins@${SHA:0:7}"
