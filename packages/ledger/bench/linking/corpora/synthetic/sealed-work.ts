export const sealedWork = `
pr-title|{domain}: {tech2}
pr-title|fix: {tech2}
pr-title|refactor({domain}): {tech2}
pr-title|WIP {tech2}
pr-title|perf({domain}): {tech2}
pr-title|Second pass on {tech2}
pr-body|What changed~* {tech2}~* tests included~~Rollout: no flag required
pr-body|This patch implements {tech2}~~Review by commit if you can
pr-body|tl;dr {tech2}~Verified on a copy of live data.
pr-body|Background lives in the ticket. Result: {tech2}
pr-body|{tech2}~~Risk: minimal, rollback is trivial
pr-close|Fixes {key}
pr-close|closes {key}
pr-close|Completes {key}
pr-key|See {key}
pr-key|Linked issue {key}
pr-key|belongs to {key}
pr-url|Spec is written up at {tkurl}
pr-url|Ticket for this work: {tkurl}
ticket-desc|Reported via support: {plain}~~Goal: {tech}
ticket-desc|{tech}~~User impact: {plain}
ticket-desc|As the customer tells it: {plain}~~Engineering summary: {tech}
ticket-desc|### Problem~{plain}~### Scope of change~{tech}
commit|wip
commit|fix lint errors
commit|address review comments
commit|{tech2}
commit|add missing test case
commit|rename helper
commit|{tech2}, take 2
commit|format
commit|remove experiment
commit|fixup
commit|tidy up
session-title|{tech2}
session-title|Automated task: {tech2}
session-text|The goal was {tech2}. Inspected the code paths involved, made the edit, ran the suite and it came back green.
session-text|Completed {tech2} with extra coverage. One flaky test needed a second run.
session-text|Wrap up: {tech2}. Follow-ups are noted in the branch description.
session-url|Work done on {tech2}; the pull request is {url}.
session-url|Shipped a patch ({tech2}) and raised {url} awaiting a person's approval.
deploy-head|Changelog for {repo}
deploy-head|Rolling out {repo} to production
deploy-foot|health checks passing
deploy-foot|latency flat after release
`;
