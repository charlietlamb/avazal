export const DOMAIN = `How work moves through a software team:
- A ticket (e.g. ABC-123) describes a bug, request or task. A pull request (PR) implements a ticket; its branch name or description often carries the ticket key. Several PRs can serve one ticket: a primary fix, a follow-up, a revert.
- Commits are pushed to a PR's branch. When a PR merges to main, a deploy ships it; deploy and release notes list the PRs that went out.
- People talk about this work in chat: reporting the bug in their own words, asking for review, saying a fix is out, asking someone to pick it up. They rarely quote the ticket key and often describe the symptom, not the fix.
- A reply in a thread continues the thread's topic unless it clearly switches to something else. Short acknowledgements in a thread ("ok", "thanks", "on it") belong to the thread's topic.
- Small talk, social plans, scheduling, office logistics and drills are not about any ticket or PR, even when they share words with one ("reminder", "lunch", "shard map printout").
- A message is about a candidate only if a teammate reading it would say it concerns that specific piece of work, not merely the same product area.`;
