import { expect, test } from "bun:test";
import {
  HttpClient,
  type HttpClientRequest,
  HttpClientResponse,
  UrlParams,
} from "@effect/platform";
import { Effect, Option, Redacted } from "effect";
import { capy } from "../src/harness/capy/capy";

const captain = (id: string, projectId: string, extra = {}) => ({
  id,
  projectId,
  name: id,
  status: "idle",
  archived: false,
  crewCount: 1,
  ...extra,
});

const PAGES: Readonly<Record<string, unknown>> = {
  first: {
    items: [
      captain("ada", "project_1", { status: "working", crewCount: 4 }),
      captain("other", "project_2"),
      captain("retired", "project_1", { archived: true }),
    ],
    cursor: "1:next",
  },
  "1:next": {
    items: [
      captain("marlow", "project_1", { status: "archived" }),
      captain("juno", "project_1"),
    ],
    cursor: null,
  },
};

const THREAD = {
  id: "jam_01",
  projectId: "project_1",
  authorId: "user_1",
  status: "working",
  visibility: "private",
};

const bodies: unknown[] = [];

const respond = (request: HttpClientRequest.HttpClientRequest) => {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/captains")) {
    const cursor = UrlParams.getFirst(request.urlParams, "cursor");
    return Response.json(PAGES[Option.getOrElse(cursor, () => "first")]);
  }
  if (url.pathname.endsWith("/users")) {
    return Response.json({
      items: [{ id: "user_1", email: "ada@acme.test" }],
    });
  }
  if (request.method === "POST" && url.pathname.endsWith("/threads")) {
    const body = request.body;
    if (body._tag === "Uint8Array") {
      bodies.push(JSON.parse(new TextDecoder().decode(body.body)));
    }
  }
  return Response.json(THREAD);
};

const vendor = HttpClient.make((request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, respond(request)))
);

const withCapy = <A, E>(
  use: (
    client: Effect.Effect.Success<ReturnType<typeof capy.connect>>
  ) => Effect.Effect<A, E>
) =>
  Effect.flatMap(capy.connect(Redacted.make("capy_test")), use).pipe(
    Effect.provideService(HttpClient.HttpClient, vendor),
    Effect.runPromise
  );

test("Capy lists the live captains of one project across pages", async () => {
  const captains = await withCapy((client) =>
    client.captains === undefined
      ? Effect.die("Capy lists captains")
      : client.captains("project_1")
  );
  expect(captains).toEqual([
    { id: "ada", name: "ada", crew: 4, status: "working" },
    { id: "juno", name: "juno", crew: 1, status: "idle" },
  ]);
});

test("a Capy run started under a captain joins its crew", async () => {
  bodies.length = 0;
  await withCapy((client) =>
    client.start({
      captainId: "ada",
      images: [],
      prompt: "Fix invite links",
      requester: { email: "ada@acme.test", name: "Ada" },
      requestId: "arun_1",
      secrets: {},
      targetId: "project_1",
      title: "Fix invite links",
    })
  );
  expect(bodies).toEqual([
    expect.objectContaining({
      captainId: "ada",
      projectId: "project_1",
      visibility: "private",
    }),
  ]);
});
