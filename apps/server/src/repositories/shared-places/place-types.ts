import type { ConversationKind } from "@avazal/schema/chat/chat";
import type {
  ChatWorkspaceId,
  ConversationId,
  ExternalId,
} from "@avazal/schema/chat/ids";
import type { FileMode } from "@avazal/schema/chat/messages/message";
import type { Option } from "effect";

export interface SharedHost {
  readonly id: ConversationId;
  readonly kind: ConversationKind;
  readonly name: string | null;
  readonly roster: ReadonlySet<string>;
}

export interface SharedPlace {
  readonly fileId: ExternalId;
  readonly hosts: readonly SharedHost[];
  readonly organizationId: string;
  readonly sharerId: Option.Option<string>;
  readonly sharerName: Option.Option<string>;
  readonly title: string;
  readonly workspaceExternalId: string;
  readonly workspaceId: ChatWorkspaceId;
  readonly workspaceName: string;
}

export interface SlackSeat {
  readonly connected: boolean;
  readonly guest: boolean;
  readonly memberExternalId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export type RosterSeat = Omit<SlackSeat, "guest">;

export type SharedFileMode = Extract<FileMode, "list" | "canvas">;

export interface PartnerRoute {
  readonly conversationId: ConversationId;
  readonly organizationId: string;
}
