export const confirmWork = `
pr-title|{domain} - {tech2}
pr-title|bugfix: {tech2}
pr-title|cleanup({domain}): {tech2}
pr-title|{tech2} (draft)
pr-title|speedup({domain}): {tech2}
pr-title|Round two of {tech2}
pr-body|Summary~* {tech2}~* specs added~~Deployment: no toggle needed
pr-body|This change delivers {tech2}~~Please read the commits in sequence
pr-body|in short: {tech2}~Exercised against a snapshot of production.
pr-body|Why is in the issue. Outcome: {tech2}
pr-body|{tech2}~~Blast radius: small, simple rollback
pr-close|Closes {key}
pr-close|resolves {key}
pr-close|Finishes {key}
pr-key|Refs {key}
pr-key|Related ticket {key}
pr-key|part of {key}
pr-url|Design notes live at {tkurl}
pr-url|Tracking item: {tkurl}
ticket-desc|From the helpdesk: {plain}~~Aim: {tech}
ticket-desc|{tech}~~What users see: {plain}
ticket-desc|In the customer's voice: {plain}~~Technical brief: {tech}
ticket-desc|### Context~{plain}~### Work needed~{tech}
commit|more tweaks
commit|satisfy the linter
commit|apply reviewer feedback
commit|{tech2}
commit|cover edge case in spec
commit|better name
commit|{tech2}, attempt 3
commit|prettier
commit|drop the spike
commit|squash me
commit|minor cleanup
session-title|{tech2}
session-title|Agent task: {tech2}
session-text|Objective was {tech2}. Read the relevant modules, applied the change, ran checks and everything passed.
session-text|Finished {tech2} and added tests around it. A timing-sensitive test needed one rerun.
session-text|Recap: {tech2}. Next steps are written up in the branch notes.
session-url|Task finished for {tech2}; the proposal is at {url}.
session-url|Pushed a fix ({tech2}) and raised {url} so a person can review.
deploy-head|Release notes for {repo}
deploy-head|Production push of {repo}
deploy-foot|smoke tests green
deploy-foot|error rate unchanged after rollout
`;
