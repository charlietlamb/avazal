import { Data } from "effect";

const MESSAGES = {
  CompletionNotLoaded: "Reload completion before making changes.",
  MergeRuleNotLoaded: "Reload the todo before changing its merge rule.",
  DevelopmentNotLoaded: "Reload development before making changes.",
  DocumentsNotLoaded: "Reload linked documents before making changes.",
  CommentsNotLoaded: "Comments are unavailable",
  ListNotLinked: "This list isn't linked to a Slack workspace",
  SlackViewNotSelected: "This list has no Slack view to add the column to",
  WorkspaceNotSelected: "No workspace",
} as const;

type Reason = keyof typeof MESSAGES;

export class TaskWriteBlocked extends Data.TaggedError("TaskWriteBlocked")<{
  readonly reason: Reason;
  readonly message: string;
}> {
  constructor(reason: Reason) {
    super({ reason, message: MESSAGES[reason] });
  }
}
