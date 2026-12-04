# 0005. Slack agents and bot members

Status: Accepted

## Context

Slack presents some bots as agents, but that information is only given to the web client session that the desktop app holds. The OAuth user profile does not say which bot members are agents.

## Decisions

### Agent tagging depends on the desktop session

Slack only says which bots it shows as agents to the desktop session, and tags those bot members "Agent"; the OAuth user profile does not. `ReadAgentMembers` is therefore a desktop request, `agentMembersQuery` is only filled when a session exists, and the web leaves the tag off (`tagOf`) when the set is unknown. Tagging without the session would label every bot wrongly. Applies to `packages/schema/src/desktop/slack/slack-channel-requests.ts` (`ReadAgentMembers`), `apps/web/src/chat/channels/slack-query.ts` (`agentMembersQuery`) and `apps/web/src/components/chat/details/apps-tab.tsx` (`tagOf`).

### Sidebar filters follow where Slack puts agent DMs

Only the web session sees `agent_status`; Slack keeps agent DMs in Direct messages and other bot DMs under Apps. `agentsOf` derives the agent set so the sidebar filter files DMs the same way. Applies to `apps/desktop/src/main/slack/views/slack-sidebar-filter.ts` (`agentsOf`).
