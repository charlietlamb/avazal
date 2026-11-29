import { AccessLive as AccessCoreLive } from "@avazal/access/access";
import { GrantLevelsLive } from "@avazal/access/grant-levels";
import { ObjectPolicies, type Policies } from "@avazal/access/policy";
import { calendarEventPolicy } from "@avazal/calendar/access/calendar-event-policy";
import { chatConversationPolicy } from "@avazal/chat/access/chat-conversation-policy";
import { contactPolicy } from "@avazal/contacts/access/contact-policy";
import { mailThreadPolicy } from "@avazal/mail/access/mail-thread-policy";
import { Effect, Layer } from "effect";

const ObjectPoliciesLive = Layer.effect(
  ObjectPolicies,
  Effect.map(
    Effect.all({
      MailThread: mailThreadPolicy,
      Contact: Effect.succeed(contactPolicy),
      CalendarEvent: calendarEventPolicy,
      ChatConversation: chatConversationPolicy,
    }),
    (policies) => policies satisfies Policies
  )
);

export const AccessLive = AccessCoreLive.pipe(
  Layer.provide(Layer.merge(ObjectPoliciesLive, GrantLevelsLive))
);
