import { Config, Context, Effect, Layer } from "effect";
import { fakeRuntime, serveFake } from "../server/fake-server";
import { subjectOf } from "./auth/identity";
import { makeFakeState } from "./fake-state";
import { handle } from "./http/routes";
import { makeOperations } from "./operations";
import type { GmailFakeOperations } from "./operations-shape";

export type {
  FakeCalendar,
  FakeEvent,
  FakeEventInput,
  FakeEventTime,
} from "./calendar/calendar-state";
export type { FakeCompliance, FakePostmasterDay } from "./postmaster";

export interface GmailFakeShape extends GmailFakeOperations {
  readonly baseUrl: string;
  readonly emailAddress: string;
  readonly revokeUrl: string;
  readonly subject: string;
  readonly tokenUrl: string;
}

export class GmailFake extends Context.Tag("@avazal/fakes/gmail/GmailFake")<
  GmailFake,
  GmailFakeShape
>() {}

const isGmailApi = (request: Request) => {
  const { pathname } = new URL(request.url);
  return ["/gmail/", "/upload/gmail/", "/batch/gmail"].some((prefix) =>
    pathname.startsWith(prefix)
  );
};

export const makeGmailFake = (emailAddress: string, port = 0) =>
  Effect.gen(function* () {
    const { now, warn } = yield* fakeRuntime;
    const logRequests = yield* Config.boolean("GOOGLE_FAKE_LOG_REQUESTS").pipe(
      Config.withDefault(false),
      Effect.orDie
    );
    const state = makeFakeState(emailAddress, logRequests, warn);
    const { baseUrl } = yield* serveFake({
      port,
      latencyMs: (request) => (isGmailApi(request) ? state.latencyMs : 0),
      fetch: (request) => handle(state, request, now()),
    });
    return GmailFake.of({
      ...makeOperations(state),
      baseUrl,
      tokenUrl: `${baseUrl}/token`,
      revokeUrl: `${baseUrl}/revoke`,
      emailAddress,
      subject: subjectOf(emailAddress),
    });
  });

export const GmailFakeLive = Layer.scoped(
  GmailFake,
  makeGmailFake("owner@example.com")
);
