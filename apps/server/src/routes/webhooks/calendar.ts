import { CalendarSync } from "@avazal/calendar/calendar-sync";
import type { CalendarPushHeaders } from "@avazal/schema/calendar";
import { Effect } from "effect";

export const calendarPush = ({
  headers,
}: {
  readonly headers: CalendarPushHeaders;
}) =>
  Effect.gen(function* () {
    const outcome = yield* (yield* CalendarSync)
      .notify({
        channelId: headers["x-goog-channel-id"],
        resourceId: headers["x-goog-resource-id"],
        state: headers["x-goog-resource-state"],
        token: headers["x-goog-channel-token"],
      })
      .pipe(Effect.orDie);
    yield* Effect.logInfo("calendar push").pipe(
      Effect.annotateLogs({ outcome })
    );
  }).pipe(Effect.withSpan("Webhooks.calendar"));
