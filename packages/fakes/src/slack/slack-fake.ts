import { Context, Effect, Layer } from "effect";
import { fakeRuntime, serveSocketFake } from "../server/fake-server";
import { makeFakeState } from "./fake-state";
import { unlistedThrottle } from "./harness";
import { emitEvent } from "./http/events";
import { handle } from "./http/routes";
import { type SocketData, socketHandlers } from "./http/socket";
import { defaultTeamIcon } from "./messages/render";
import { OPENID_DISCOVERY_PATH } from "./openid";
import { makeOperations } from "./operations";
import type { SlackFakeOperations } from "./operations-shape";
import {
  DEFAULT_WORKSPACE,
  seedDefaultWorkspace,
} from "./workspace/default-workspace";
import type { FakeTeam } from "./workspace/workspace-state";

export type { ChaosStats, FakeChaos } from "./chaos/chaos";
export type { ScopeRequest } from "./consent";
export type { FakeRequestLog } from "./harness";
export type { Envelope, FakeDelivery } from "./http/events";
export type { FakeCdnFaults } from "./messages/cdn-faults";
export type { FakeShareInput } from "./messages/media";
export type { FakePostInput } from "./messages/messages";
export type { FakeReactionInput } from "./messages/reactions";
export type { FakeUserInput } from "./messages/render";
export type { FakePosted, SlackFakeOperations } from "./operations-shape";
export type {
  FakeGeneratedWorkspace,
  FakeWorkspaceInput,
} from "./workspace/generate";
export type { FakeConversationInput } from "./workspace/setup";
export type {
  FakeBookmark,
  FakeCanvasCommentInput,
  FakeCanvasInput,
  FakeListInput,
  FakeSurfaceOperations,
} from "./workspace/surfaces";
export type {
  FakeConversationKind,
  FakeFile,
  FakeScheduled,
  FakeTab,
  FakeTeam,
  SlackMessageJson,
  SlackUserJson,
} from "./workspace/workspace-state";

export interface SlackFakeShape extends SlackFakeOperations {
  readonly apiUrl: string;
  readonly authorizeUrl: string;
  readonly baseUrl: string;
  readonly openIdDiscoveryUrl: string;
  readonly team: FakeTeam;
  readonly tokenUrl: string;
}

export class SlackFake extends Context.Tag("@avazal/fakes/slack/SlackFake")<
  SlackFake,
  SlackFakeShape
>() {}

export interface SlackFakeOptions {
  readonly afterApiResponse?: (
    method: string,
    response: Response
  ) => Response | Promise<Response>;
  readonly apiAppId?: string;
  readonly appToken?: string;
  readonly autoEvents?: boolean;
  readonly clientId?: string;
  readonly clientSecret?: string;
  readonly consentingUser?: string;
  readonly deduplicatePosts?: boolean;
  readonly port?: number;
  readonly team?: FakeTeam;
  readonly unlisted?: boolean;
  readonly workspace?: "default" | "empty";
}

export const makeSlackFake = (options: SlackFakeOptions = {}) =>
  Effect.gen(function* () {
    const { now, warn } = yield* fakeRuntime;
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
    state.harness.deduplicatePosts = options.deduplicatePosts ?? true;
    const operations = makeOperations(state);
    const { baseUrl } = yield* serveSocketFake<SocketData>({
      port: options.port ?? 0,
      fetch: async (request, server) => {
        const response = await handle(
          {
            state,
            server,
            now,
            emit: (emitted, at) => {
              emitEvent(state, at, emitted).catch((cause: unknown) =>
                warn("slack fake emit failed", cause)
              );
            },
          },
          request
        );
        const path = new URL(request.url).pathname;
        return response !== undefined && path.startsWith("/api/")
          ? (options.afterApiResponse?.(path.slice(5), response) ?? response)
          : response;
      },
      websocket: socketHandlers(state.hub, state.config.apiAppId),
    });
    const apiUrl = `${baseUrl}/api`;

    return SlackFake.of({
      ...operations,
      baseUrl,
      apiUrl,
      authorizeUrl: `${baseUrl}/oauth/v2/authorize`,
      openIdDiscoveryUrl: `${baseUrl}${OPENID_DISCOVERY_PATH}`,
      tokenUrl: `${apiUrl}/oauth.v2.access`,
      team,
    });
  });

export const SlackFakeLive = Layer.scoped(SlackFake, makeSlackFake());
