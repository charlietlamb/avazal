import { Clock, Context, Effect, Layer, Runtime } from "effect";
import { controlRoutes } from "./control-routes";
import { DEFAULT_WORKSPACE, seedDefaultWorkspace } from "./default-workspace";
import { emitEvent } from "./events";
import { makeFakeState } from "./fake-state";
import { unlistedThrottle } from "./harness";
import { makeOperations } from "./operations";
import type { SlackFakeOperations } from "./operations-shape";
import { defaultTeamIcon } from "./render";
import { handle } from "./routes";
import { type SocketData, socketHandlers } from "./socket";
import type { FakeTeam } from "./workspace-state";

export type { ScopeRequest } from "./consent";
export type { Envelope, FakeDelivery } from "./events";
export type { FakeRequestLog } from "./harness";
export type { FakePostInput } from "./messages";
export type { FakePosted, SlackFakeOperations } from "./operations-shape";
export type { FakeReactionInput } from "./reactions";
export type { FakeUserInput } from "./render";
export type { FakeConversationInput } from "./setup";
export type {
  FakeBookmark,
  FakeCanvasInput,
  FakeListInput,
  FakeSurfaceOperations,
} from "./surfaces";
export type {
  FakeConversationKind,
  FakeFile,
  FakeScheduled,
  FakeTeam,
  SlackMessageJson,
  SlackUserJson,
} from "./workspace-state";

export interface SlackFakeShape extends SlackFakeOperations {
  readonly apiUrl: string;
  readonly authorizeUrl: string;
  readonly baseUrl: string;
  readonly team: FakeTeam;
  readonly tokenUrl: string;
}

export class SlackFake extends Context.Tag("@avazal/slack-fake/SlackFake")<
  SlackFake,
  SlackFakeShape
>() {}

export interface SlackFakeOptions {
  readonly apiAppId?: string;
  readonly appToken?: string;
  readonly autoEvents?: boolean;
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly consentingUser?: string;
  readonly port?: number;
  readonly team?: FakeTeam;
  readonly unlisted?: boolean;
  readonly workspace?: "default" | "empty";
}

export const makeSlackFake = (options: SlackFakeOptions = {}) =>
  Effect.gen(function* () {
    const runtime = yield* Effect.runtime<never>();
    const now = () => Runtime.runSync(runtime)(Clock.currentTimeMillis);
    const team = options.team ?? {
      id: DEFAULT_WORKSPACE.team,
      name: "Fake Workspace",
      domain: "fake-workspace",
      icon: defaultTeamIcon(DEFAULT_WORKSPACE.team),
    };
    const state = makeFakeState(
      team,
      {
        apiAppId: options.apiAppId ?? "A0FAKEAPP",
        appToken: options.appToken ?? "xapp-1-A0FAKEAPP-fake",
        autoEvents: options.autoEvents ?? true,
        clientId: options.clientId ?? "fake-client-id",
        clientSecret: options.clientSecret ?? "fake-client-secret",
        verificationToken: "fake-verification-token",
      },
      options.consentingUser ?? DEFAULT_WORKSPACE.alice
    );
    if ((options.workspace ?? "default") === "default") {
      seedDefaultWorkspace(state.workspace, now());
    }
    if (options.unlisted === true) {
      state.harness.throttle = unlistedThrottle();
    }
    const operations = makeOperations(state);
    const controls = new Map(
      [...controlRoutes(operations)].map(([name, run]) => [
        name,
        (body: unknown) => Runtime.runPromise(runtime)(run(body)),
      ])
    );
    const server = yield* Effect.acquireRelease(
      Effect.sync(() =>
        Bun.serve<SocketData>({
          hostname: "127.0.0.1",
          port: options.port ?? 0,
          fetch: (request, bunServer) =>
            handle(
              {
                state,
                server: bunServer,
                controls,
                now,
                emit: (emitted, at) => {
                  emitEvent(state, at, emitted).catch(() => undefined);
                },
              },
              request
            ),
          websocket: socketHandlers(state.hub, state.config.apiAppId),
        })
      ),
      (running) => Effect.promise(() => running.stop(true))
    );
    const baseUrl = `http://127.0.0.1:${server.port}`;
    const apiUrl = `${baseUrl}/api`;

    return SlackFake.of({
      ...operations,
      baseUrl,
      apiUrl,
      authorizeUrl: `${baseUrl}/oauth/v2/authorize`,
      tokenUrl: `${apiUrl}/oauth.v2.access`,
      team,
    });
  });

export const SlackFakeLive = Layer.scoped(SlackFake, makeSlackFake());
