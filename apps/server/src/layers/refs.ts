import { makeCalendarObjectKind } from "@avazal/calendar/calendar-object-kind";
import { makeChatObjectKind } from "@avazal/chat/chat-object-kind";
import { makeDocumentObjectKind } from "@avazal/documents/document-object-kind";
import { makeMailObjectKind } from "@avazal/mail/mail-object-kind";
import { ObjectKinds } from "@avazal/refs/object-kinds";
import { ObjectRefsLive } from "@avazal/refs/object-refs";
import { Effect, Layer } from "effect";

const ObjectKindsLive = Layer.effect(
  ObjectKinds,
  Effect.all([
    makeMailObjectKind,
    makeCalendarObjectKind,
    makeChatObjectKind,
    makeDocumentObjectKind,
  ])
);

export const RefsLive = ObjectRefsLive.pipe(Layer.provide(ObjectKindsLive));
