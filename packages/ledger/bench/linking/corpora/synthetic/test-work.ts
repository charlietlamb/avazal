export const testWork = `
pr-title|{domain}: {tech2}
pr-title|fix: {tech2}
pr-title|refactor({domain}): {tech2}
pr-title|{tech2} 🚧
pr-title|perf({domain}): {tech2}
pr-title|Second pass - {tech2}
pr-body|Changes~- {tech2}~- tests~~Rollout: behind no flag
pr-body|Implements the following: {tech2}~~Reviewers: see commit history for the order of changes
pr-body|tl;dr {tech2}~Checked on a copy of prod data.
pr-body|Motivation is in the ticket. Net effect: {tech2}
pr-body|{tech2}~~Risk: low, easy to revert
pr-close|Resolves {key}
pr-close|fixes {key}
pr-close|Completes {key}
pr-key|See {key}
pr-key|Linked issue {key}
pr-key|for {key}
pr-url|Spec and discussion: {tkurl}
pr-url|Issue: {tkurl}
ticket-desc|As reported in support: {plain}~~Goal: {tech}
ticket-desc|{tech}~~Observed behaviour: {plain}
ticket-desc|Customer words: {plain}~~Engineering scope: {tech}
ticket-desc|## Background~{plain}~## Task~{tech}
commit|wip wip
commit|fix lint errors
commit|address review comments
commit|{tech2}
commit|add missing test
commit|rename var
commit|{tech2}, take 2
commit|fmt
commit|undo experiment
commit|rebase fixups
commit|tidy up
session-title|{tech2}
session-title|Autonomous run for: {tech2}
session-text|Goal was {tech2}. Explored the codebase, made the edit, ran lint and tests, all green.
session-text|Implemented {tech2} and wrote regression coverage. One flaky test retried successfully.
session-text|Summary of work: {tech2}. Left follow-up notes in the branch description.
session-url|Work complete for {tech2}; changes are proposed in {url}.
session-url|Pushed my solution ({tech2}) and opened {url} for human review.
deploy-head|Changelog, {repo}
deploy-head|Prod release of {repo}
deploy-foot|health checks passing
deploy-foot|no regressions seen post-deploy
`;
