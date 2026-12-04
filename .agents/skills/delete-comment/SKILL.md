---
name: delete-comment
description: Sweep code comments out of the repo or one section of it. Classify each comment as tautology, excuse, stale or decision record; delete it, file a GitHub issue for each hack an excuse was covering, move decision records into docs/adr, and ratchet the comment baseline down. Use for /delete-comment, "remove the comments", "clear the comment baseline", or when `bun run check:comments` fails.
---

# Delete comment

The repo bans comments (`CLAUDE.md`, `code-standards`). `bun run check:comments` fails on any new one, and `scripts/comments/baseline.json` lists the files that still carry old ones. This skill clears that baseline, one section or the whole repo at a time.

## 1. List

```
bun scripts/comments/check.ts --list            # whole repo
bun scripts/comments/check.ts --list apps/web/src/chat packages/slack
```

Each line is `path:line  first line of the comment`. Pragmas (`biome-ignore`, `@ts-expect-error`, `/// <reference>`) and licence notices (`… licence. Copyright (c) …`) are allowed and never appear. Never delete a licence notice.

Over ~80 comments, split by directory into groups of about 80 and give each group to a parallel subagent with a disjoint file set. Each one classifies, deletes, and writes JSON lines with the fields used in steps 2 and 3. The parent consolidates ADRs and issues so numbering and duplicates stay consistent.

## 2. Classify

Read the code around every comment before you judge it.

| Category | Test | Action |
| --- | --- | --- |
| Tautology | The code already says it: names, types, obvious control flow, section labels | Delete |
| Stale | It names a symbol, file or behaviour that is gone or no longer matches. Grep to prove it | Delete |
| Excuse | It explains why a hack is tolerated: workaround, magic delay, retry or sleep, `as` cast, `!important`, duplicated logic, "for now", TODO, "until X lands" | Delete, then file an issue to fix the hack |
| Decision record | A competent engineer would make a mistake without it: a vendor, browser or protocol quirk, a security or performance invariant, a rejected alternative | Delete, then move it into an ADR |

Be strict. Between tautology and decision, ask whether someone reading only the code would break something. If not, it is a tautology. Between excuse and decision, a comment that defends something hacky is an excuse.

## 3. Act

Delete every comment, whatever its category. Remove the whole line when the comment sits on its own, the whole `{/* */}` in JSX, and only the comment when it trails code. Change nothing else. An empty `catch {}` left behind is valid, so leave it.

**Excuses.** File one GitHub issue per distinct hack. Merge comments that excuse the same hack into one issue.

```
gh issue create --label comment-excuse --title "<imperative: fix the hack>" --body "<body>"
```

The body names the file and symbol, quotes the deleted comment, links the line on the base commit (`https://github.com/<owner>/<repo>/blob/<base-sha>/<path>#L<line>`), says why the hack is fragile, and proposes the proper fix. Create the label once with `gh label create comment-excuse` if it is missing.

**Decision records.** Add to `docs/adr`. Group decisions by topic, one ADR per topic, not one per comment. Append to an existing ADR when its topic fits. Otherwise create `docs/adr/NNNN-<slug>.md` with the next number and add it to `docs/adr/README.md`:

```markdown
# NNNN. <Topic>

Status: Accepted

## Context

<What forces the decision: the vendor quirk, invariant or constraint.>

## Decisions

### <Short decision title>

<Decision and consequence.> Applies to `path/to/file.ts` (`symbolName`).
```

## 4. Ratchet and verify

```
bun run fix              # also tightens scripts/comments/baseline.json
bun run check            # ultracite + check:comments
bun run typecheck
bun run knip
bun run test
```

Commit the tightened baseline with the deletions. The baseline never grows. If `check:comments` fails on a comment you need, write the decision into an ADR instead. Never add it to the baseline by hand.

Report the count per category, the issues filed, the ADRs created or extended, lines removed (`git diff --shortstat`), and what is left in the baseline.
