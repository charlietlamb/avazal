import { Clock, Config, Context, Effect, Layer, Runtime } from "effect";
import { makeFakeState } from "./fake-state";
import { subjectOf } from "./identity";
import { makeOperations } from "./operations";
import type { GmailFakeOperations } from "./operations-shape";
import { handle } from "./routes";

export type {
  FakeCalendar,
  FakeEvent,
  FakeEventInput,
  FakeEventTime,
} from "./calendar-state";
export type { FakeCompliance, FakePostmasterDay } from "./postmaster";

export interface GmailFakeShape extends GmailFakeOperations {
  readonly baseUrl: string;
  readonly emailAddress: string;
  readonly revokeUrl: string;
  readonly subject: string;
  readonly tokenUrl: string;
}

export class GmailFake extends Context.Tag("@avazal/gmail-fake/GmailFake")<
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
    const runtime = yield* Effect.runtime<never>();
    const now = () => Runtime.runSync(runtime)(Clock.currentTimeMillis);
    const logRequests = yield* Config.boolean("GOOGLE_FAKE_LOG_REQUESTS").pipe(
      Config.withDefault(false),
      Effect.orDie
    );
    const state = makeFakeState(emailAddress, logRequests, (message, cause) =>
      Runtime.runFork(runtime)(Effect.logWarning(message, cause))
    );
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve({
          hostname: "127.0.0.1",
          port,
          fetch: async (request) => {
            if (state.latencyMs > 0 && isGmailApi(request)) {
              await Bun.sleep(state.latencyMs);
            }
            return handle(state, request, now());
          },
        })
      ),
      (server) => Effect.promise(() => server.stop(true))
    );
    const baseUrl = `http://127.0.0.1:${server.port}`;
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
