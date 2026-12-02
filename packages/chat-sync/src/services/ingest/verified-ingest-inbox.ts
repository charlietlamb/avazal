import type { DecodedDelivery } from "@avazal/chat/ports/chat-provider-types";
import type { Transient } from "@avazal/schema/providers/errors";
import { Context, type Effect, type Option } from "effect";
import type { SyncWorkspace } from "../sync-store";
import type { ConversationLookup } from "./announcements";

export class VerifiedIngestInbox extends Context.Tag(
  "@avazal/chat-sync/VerifiedIngestInbox"
)<
  VerifiedIngestInbox,
  {
    readonly persist: (input: {
      readonly workspace: SyncWorkspace;
      readonly decoded: DecodedDelivery;
      readonly rawBody: string;
      readonly lookup: ConversationLookup;
    }) => Effect.Effect<Option.Option<boolean>, Transient>;
  }
>() {}
