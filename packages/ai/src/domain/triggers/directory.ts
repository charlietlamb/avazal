import type { CredentialView } from "@avazal/schema/agents/runs/credentials-api";
import type { ConversationId, ExternalId } from "@avazal/schema/chat/ids";

export interface NamedChannel {
  readonly id: ConversationId;
  readonly name: string;
  readonly shared: boolean;
}

export interface NamedList {
  readonly conversationId: ConversationId;
  readonly id: ExternalId;
  readonly name: string;
}

export interface NamedSender {
  readonly id: string;
  readonly name: string;
}

export interface Directory {
  readonly channels: readonly NamedChannel[];
  readonly keys: readonly CredentialView[];
  readonly lists: readonly NamedList[];
  readonly senders: readonly NamedSender[];
}
