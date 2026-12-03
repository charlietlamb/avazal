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
  avatar: { kind: "preset", value: "capy-avatar-2", background: "#4471D0" },
  status: "idle",
  archived: false,
  crewCount: 1,
  ...extra,
});

const PAGES: Readonly<Record<string, unknown>> = {
  first: {
    items: [
      captain("ada", "project_1", {
        status: "working",
        crewCount: 4,
        avatar: {
          kind: "emoji",
          value: "🦫",
          background: "#E0A033",
          image: "/uploads/ada.png",
        },
      }),
      captain("other", "project_2"),
      captain("retired", "project_1", { archived: true }),
    ],
    cursor: "1:next",
  },
  "1:next": {
    items: [
      captain("marlow", "project_1", { status: "archived" }),
      captain("juno", "project_1"),
      captain("wren", "project_1", {
        avatar: { kind: "emoji", value: "🦉", background: "#5AAB6B" },
      }),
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

const listed = (id: string, extra = {}) => ({
  id,
  authorId: "user_1",
  title: id,
  archived: false,
  updatedAt: "2026-12-03T10:00:00.000Z",
  ...extra,
});

const THREADS = {
  items: [
    listed("ada"),
    listed("retired"),
    listed("jam_login", { updatedAt: "2026-12-03T11:00:00.000Z" }),
    listed("jam_old"),
    listed("jam_theirs", { authorId: "user_2" }),
  ],
};

const bodies: unknown[] = [];

const respond = (request: HttpClientRequest.HttpClientRequest) => {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/captains")) {
    const cursor = UrlParams.getFirst(request.urlParams, "cursor");
    return Response.json(PAGES[Option.getOrElse(cursor, () => "first")]);
  }
  if (url.pathname.endsWith("/projects")) {
    return Response.json({ items: [{ id: "project_1", name: "acme/web" }] });
  }
  if (request.method === "GET" && url.pathname.endsWith("/threads")) {
    return Response.json(THREADS);
  }
  if (url.pathname.endsWith("/users")) {
    return Response.json({
      items: [{ id: "user_1", email: "ada@acme.test" }],
    });
  }
  if (request.method === "POST" && url.pathname.endsWith("/threads")) {
    const body = request.body;
    const sent =
      body._tag === "Uint8Array"
        ? JSON.parse(new TextDecoder().decode(body.body))
        : {};
    bodies.push(sent);
    if (sent.captainId === "locked") {
      return Response.json(
        {
          _tag: "capy/CrewRefused",
          reason: "owner_outside",
          message: "Only the Captain's people can join its crew.",
          confirmable: false,
        },
        { status: 409 }
      );
    }
  }
  return Response.json(THREAD);
};

const vendor = HttpClient.make((request) =>
  Effect.succeed(HttpClientResponse.fromWeb(request, respond(request)))
);

const withCapy = <A, E>(
  use: (
    client: Effect.Effect.Success<ReturnType<typeof capy.http>>
  ) => Effect.Effect<A, E>
) =>
  Effect.flatMap(
    capy.http(Effect.succeed(Redacted.make("capy_test"))),
    use
  ).pipe(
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
    {
      id: "ada",
      name: "ada",
      avatar: {
        background: "#E0A033",
        emoji: null,
        picture: "https://capy.ai/uploads/ada.png",
      },
      crew: 4,
      status: "working",
    },
    {
      id: "juno",
      name: "juno",
      avatar: {
        background: "#4471D0",
        emoji: null,
        picture: "https://capy.ai/avatars/capy-avatar-2.png",
      },
      crew: 1,
      status: "idle",
    },
    {
      id: "wren",
      name: "wren",
      avatar: { background: "#5AAB6B", emoji: "🦉", picture: null },
      crew: 1,
      status: "idle",
    },
  ]);
});

test("a Capy run started under a captain joins its crew", async () => {
  bodies.length = 0;
  await withCapy((client) =>
    client.start({
      captainId: "ada",
      images: [],
      model: null,
      prompt: "Fix invite links",
      requester: { email: "ada@acme.test", name: "Ada" },
      requestId: "arun_1",
      secrets: {},
      targetId: "project_1",
      title: "Fix invite links",
    })
  );
  expect(bodies).toEqual([
    expect.objectContaining({ captainId: "ada", projectId: "project_1" }),
  ]);
  expect(bodies[0]).not.toHaveProperty("visibility");
});

test("a Capy crew refusal explains itself in Capy's words", async () => {
  const failure = await withCapy((client) =>
    client
      .start({
        captainId: "locked",
        images: [],
        model: null,
        prompt: "Fix invite links",
        requester: { email: "ada@acme.test", name: "Ada" },
        requestId: "arun_2",
        secrets: {},
        targetId: "project_1",
        title: "Fix invite links",
      })
      .pipe(Effect.flip)
  );
  expect(failure).toMatchObject({
    reason: "rejected",
    startNotAccepted: true,
    message: "Only the Captain's people can join its crew.",
  });
});

test("Capy imports the requester's threads with their project, never a captain's own thread", async () => {
  const sessions = await withCapy((client) =>
    client.recent === undefined
      ? Effect.die("Capy lists recent threads")
      : client.recent({ email: "ada@acme.test", name: "Ada" })
  );
  expect(sessions.map(({ id, targetId }) => [id, targetId])).toEqual([
    ["jam_login", "project_1"],
    ["jam_old", "project_1"],
  ]);
});
