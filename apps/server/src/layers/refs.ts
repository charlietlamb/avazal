import { makeArtifactObjectKind } from "@avazal/agents/repositories/artifact-object-kind";
import { makeRunObjectKind } from "@avazal/agents/repositories/run-object-kind";
import { makeCalendarObjectKind } from "@avazal/calendar/repositories/calendar-object-kind";
import { makeChatObjectKind } from "@avazal/chat/repositories/chat-object-kind";
import { makeDocumentObjectKind } from "@avazal/documents/repositories/document-object-kind";
import { makeLinearObjectKind } from "@avazal/linear/repositories/linear-object-kind";
import { makeMailObjectKind } from "@avazal/mail/repositories/mail-object-kind";
import { ObjectKinds } from "@avazal/schema/refs/object-kinds";
import { ObjectRefsLive } from "@avazal/schema/refs/object-refs";
import { Effect, Layer } from "effect";

const ObjectKindsLive = Layer.effect(
  ObjectKinds,
  Effect.all([
    makeMailObjectKind,
    makeCalendarObjectKind,
    makeDocumentObjectKind,
    makeChatObjectKind,
    makeRunObjectKind,
    makeArtifactObjectKind,
    makeLinearObjectKind,
  ])
);

export const RefsLive = ObjectRefsLive.pipe(Layer.provide(ObjectKindsLive));
