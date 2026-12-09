import { Data } from "effect";

const MESSAGES = {
  OpenDirectMessage: "No chat workspace",
  UpdateProfile: "No chat workspace",
  UpdatePhoto: "No workspace selected",
  EditSidebar: "No chat workspace",
  SearchMessages: "Choose a workspace to search messages",
  LoadMessage: "Choose a workspace to load this message",
} as const;

type Reason = keyof typeof MESSAGES;

export class ChatWorkspaceRequired extends Data.TaggedError(
  "ChatWorkspaceRequired"
)<{
  readonly reason: Reason;
  readonly message: string;
}> {
  constructor(reason: Reason) {
    super({ reason, message: MESSAGES[reason] });
  }
}
