export const schemaIdMapping = {
  "../../harnesses/src/schema/harness-event.ts": {
    "Asked.Asked.questionId": "=RunQuestionId",
    "StepFinished.StepFinished.stepId": "=RunStepId",
    "StepOutput.StepOutput.stepId": "=RunStepId",
    "StepStarted.StepStarted.stepId": "=RunStepId",
  },
  "agents/agent-keys.ts": { "AgentKey.identityId": "=AgentIdentityWireId" },
  "agents/identity.ts": { "AgentIdentity.ownerUserId": "UserId" },
  "agents/inbox.ts": { "AgentPrompt.workspaceId": "=ChatWorkspaceWireId" },
  "agents/route.ts": { "RoutableIdentity.ownerUserId": "UserId" },
  "agents/runs/run.ts": {
    "ItemChange.receiptId": "ReceiptId",
    "RunAnswer.questionId": "=RunQuestionId",
  },
  "calendar/api.ts": {
    "CalendarView.accountId": "=MailAccountWireId",
    "CalendarView.id": "=CalendarId",
    "CalendarEventView.id": "=CalendarEventWireId",
    "CalendarEventView.calendarId": "=CalendarId",
    "EventThread.id": "=MailThreadWireId",
  },
  "desktop/desktop.ts": {
    "SlackHistoryRequest.workspaceId": "=ChatWorkspaceWireId",
    "SlackWorkspaceRef.workspaceId": "=ChatWorkspaceWireId",
    "SlackImportStatuses.workspaceId": "=ChatWorkspaceWireId",
    "LocalMcpClient.identityId": "=AgentIdentityWireId",
  },
  "api/agents/decisions.ts": { stepId: "=RunStepId" },
  "agents/runs/events.ts": {
    "Answered.Answered.questionId": "=RunQuestionId",
    "Undone.Undone.stepId": "=RunStepId",
  },
  "mail/ai.ts": {
    "ThreadRow.id": "=MailThreadWireId",
    "ThreadRow.accountId": "=MailAccountWireId",
    "ThreadMessage.id": "=MailMessageWireId",
  },
  "tasks/tasks.ts": {
    "ChoiceOption.id": "=ChoiceOptionId",
    "TaskField.id": "=TaskFieldId",
    "ListView.id": "=ListViewId",
  },
  "tasks/work-completion.ts": {
    "WorkCompletionRequest.requestId": "UUID=WorkCompletionRequestId",
    "WorkCompletionRequest.repair": "UUID=WorkCompletionRequestId",
  },
  "chat/live-events.ts": {
    "ChatCanvasFrame.fileId": "ExternalId",
    "ChatCanvasFrame.memberId": "ExternalId",
  },
  "mail/api/inbox.ts": { "InboxMailbox.id": "=MailAccountWireId" },
  "mail/api/outbox.ts": { "ScheduledSend.accountId": "=MailAccountWireId" },
  "mail/sending/send-as.ts": {
    "ComposeSenders.accountId": "=MailAccountWireId",
  },
  "mail/settings.ts": {
    "ConnectedMailbox.id": "=MailAccountWireId",
    "PermissionRequest.accountId": "=MailAccountWireId",
  },
  "principal.ts": { "Agent.identityId": "AgentIdentityId" },
  "public/accounts.ts": { "AccountProvider.slack.memberId": "ExternalId" },
  "public/conversations.ts": { "MailProvider.accountId": "=MailAccountWireId" },
  "public/me.ts": { "Me.identity.id": "=AgentIdentityWireId" },
  "refs/object-summary.ts": {
    "ObjectSummary.Artifact.workspaceId": "OrganizationId",
  },
} as const satisfies Readonly<Record<string, Readonly<Record<string, string>>>>;
