import { decodeNoticeCursor } from "@avazal/chat/domain/notices/notice-cursor";
import { Notices } from "@avazal/chat/services/notices";
import { AvazalApi } from "@avazal/schema/api/avazal-api";
import {
  encodeNoticeFrame,
  NOTICE_EVENT,
} from "@avazal/schema/chat/notices/notice";
import { CurrentMember } from "@avazal/schema/principal";
import { HttpApiBuilder, HttpServerRequest } from "@effect/platform";
import { Effect, Stream } from "effect";
import { liveStream, sessionCheck, sseResponse } from "../../http/hint-stream";

const RESUME_HEADER = "last-event-id";
const CURSOR_EVENT = "cursor";

export const NoticesApiLive = HttpApiBuilder.group(
  AvazalApi,
  "notices",
  (handlers) =>
    Effect.gen(function* () {
      const notices = yield* Notices;

      return handlers.handle("stream", () =>
        Effect.gen(function* () {
          const member = yield* CurrentMember;
          const request = yield* HttpServerRequest.HttpServerRequest;
          const sessionState = yield* sessionCheck(member);
          const resume = decodeNoticeCursor(request.headers[RESUME_HEADER]);
          const body = Stream.unwrapScoped(
            Effect.map(notices.stream(member, resume), (envelopes) =>
              liveStream(
                envelopes.pipe(
                  Stream.map((frame) =>
                    "notice" in frame
                      ? `id: ${frame.cursor}\nevent: ${NOTICE_EVENT}\ndata: ${encodeNoticeFrame(frame.notice)}`
                      : `id: ${frame.cursor}\nevent: ${CURSOR_EVENT}\ndata: {}`
                  )
                ),
                sessionState
              )
            )
          );
          return yield* sseResponse(body, sessionState);
        }).pipe(Effect.withSpan("NoticesApi.stream"))
      );
    })
);
