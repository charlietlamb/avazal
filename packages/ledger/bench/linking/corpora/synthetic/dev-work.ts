export const devWork = `
pr-title|fix({domain}): {tech2}
pr-title|{tech2}
pr-title|feat({domain}): {tech2}
pr-title|chore: {tech2}
pr-title|[{domain}] {tech2}
pr-title|{tech2} (follow-up)
pr-body|## What~{tech2}~~## Why~it was blocking people
pr-body|{tech2}. tested locally and on staging.
pr-body|Summary: {tech2}~Test plan: unit tests plus a manual pass
pr-body|This PR does the following: {tech2}.~Screenshots in the comments.
pr-body|{tech2}~~needs a quick review, nothing scary
pr-close|Fixes {key}
pr-close|Closes {key}
pr-close|resolves {key}
pr-key|Related to {key}
pr-key|Part of {key}
pr-key|ref {key}
pr-url|Ticket: {tkurl}
pr-url|Linear: {tkurl}
ticket-desc|Reported by support. {tech}.~~What users say: {plain}
ticket-desc|Problem: {plain}~~Proposal: {tech}
ticket-desc|{tech}~~Steps to repro are in the thread. Customers describe it as: {plain}
ticket-desc|Context: {plain}~Acceptance: {tech}
commit|wip
commit|fix lint
commit|address review
commit|{tech2}
commit|tweak and add test
commit|typo
commit|{tech2} (part 1)
commit|update snapshot
commit|revert accidental change
commit|bump deps and fix types
commit|handle edge case
session-title|{tech2}
session-title|Agent run: {tech2}
session-text|Investigated and implemented: {tech2}. Ran the test suite and fixed two failures.
session-text|Task: {tech2}. Made the change, added unit tests, opened a branch for review.
session-text|Read the relevant modules, then did the following: {tech2}. All checks passed locally.
session-url|Completed {tech2}; opened {url} with the changes.
session-url|Finished the task ({tech2}) and pushed it for review at {url}.
deploy-head|Release notes for {repo}
deploy-head|Deployed to production: {repo}
deploy-foot|rollout complete, no alerts
deploy-foot|smoke tests green
`;
