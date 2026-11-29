import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { SlackTriggerId, ViewId } from "@avazal/schema/slack/ids";
import type { LinksShared, Unfurls } from "@avazal/schema/slack/links";
import type {
  BotMessage,
  BotTarget,
  DmRef,
} from "@avazal/schema/slack/messages";
import type { HomeView, ModalView } from "@avazal/schema/slack/views";
import { Context, type Effect } from "effect";
import type { ChatWriteError } from "../domain/errors";

export type SurfaceError = ChatWriteError;

export class SlackSurfaces extends Context.Tag("@avazal/chat/SlackSurfaces")<
  SlackSurfaces,
  {
    readonly publishHome: (
      to: BotTarget,
      view: HomeView
    ) => Effect.Effect<void, SurfaceError>;
    readonly openModal: (
      workspaceId: ChatWorkspaceId,
      triggerId: SlackTriggerId,
      view: ModalView
    ) => Effect.Effect<ViewId, SurfaceError>;
    readonly updateModal: (
      workspaceId: ChatWorkspaceId,
      viewId: ViewId,
      view: ModalView
    ) => Effect.Effect<void, SurfaceError>;
    readonly postBlocks: (
      to: BotTarget,
      message: BotMessage
    ) => Effect.Effect<DmRef, SurfaceError>;
    readonly updateBlocks: (
      ref: DmRef,
      message: BotMessage
    ) => Effect.Effect<void, SurfaceError>;
    readonly unfurl: (
      workspaceId: ChatWorkspaceId,
      shared: LinksShared,
      unfurls: Unfurls
    ) => Effect.Effect<void, SurfaceError>;
  }
>() {}
