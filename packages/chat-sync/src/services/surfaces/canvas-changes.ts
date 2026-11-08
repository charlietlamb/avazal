import type { ChatWorkspaceId, ExternalId } from "@avazal/schema/chat/ids";
import { Context, type Effect } from "effect";

export interface CanvasChange {
  readonly editorId: ExternalId | undefined;
  readonly fileId: ExternalId;
  readonly organizationId: string;
  readonly workspaceId: ChatWorkspaceId;
}

export class CanvasChanges extends Context.Tag(
  "@avazal/chat-sync/CanvasChanges"
)<
  CanvasChanges,
  { readonly changed: (change: CanvasChange) => Effect.Effect<void> }
>() {}
