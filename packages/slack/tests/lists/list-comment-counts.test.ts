import { describe, expect, test } from "bun:test";
import { OutcomeUnknown } from "@avazal/chat/domain/errors";
import { ExternalId } from "@avazal/schema/chat/ids";
import {
  Duration,
  Effect,
  Fiber,
  FiberRef,
  Schema,
  TestClock,
  TestContext,
} from "effect";
import {
  makeSurfaces,
  type SurfaceDeps,
} from "../../src/provider/reads/slack-surfaces";
import { budgetWait } from "../../src/transport/wire";
import comments from "../fixtures/list-record-comments.json";

const list = ExternalId.make("F0EXAMPLE090");
const [root] = comments.messages;

const listFile = {
  file: {
    id: "F0EXAMPLE090",
    filetype: "list",
    list_metadata: { schema: [{ id: "Col1", key: "name", type: "text" }] },
  },
};

const items = {
  items: [
    { id: "Rec0EXAMPLE032", fields: [] },
    { id: "Rec0OTHER", fields: [] },
  ],
};

type History = Effect.Effect<unknown, OutcomeUnknown>;

const surfacesWith = (history: History, archived: unknown = { items: [] }) => {
  const channels: unknown[] = [];
  const waits: number[] = [];
  const call: SurfaceDeps["call"] = (method, params, schema) =>
    Effect.gen(function* () {
      if (method === "conversations.history") {
        channels.push(params.channel);
        waits.push(Duration.toMillis(yield* FiberRef.get(budgetWait)));
      }
      const listed = params.archived === true ? archived : items;
      const response =
        method === "conversations.history"
          ? yield* history
          : { "files.info": listFile, "slackLists.items.list": listed }[
              method as "files.info"
            ];
      return {
        result: yield* Schema.decodeUnknown(schema)(response).pipe(
          Effect.orDie
        ),
        self: ExternalId.make("U1"),
      };
    });
  const surfaces = makeSurfaces({
    call,
    download: () => Effect.succeed(""),
    listed: false,
  });
  return { channels, surfaces, waits };
};

const countsWith = (history: History) =>
  Effect.gen(function* () {
    const { surfaces, channels, waits } = surfacesWith(history);
    const fiber = yield* Effect.fork(surfaces.tasks(list));
    yield* TestClock.adjust("3 seconds");
    const content = yield* Fiber.join(fiber);
    return {
      channels,
      counts: content.tasks.map((task) => task.comments),
      waits,
    };
  }).pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);

describe("Slack list comment counts", () => {
  test("count replies on the list's comment roots", async () => {
    const { counts, channels } = await countsWith(
      Effect.succeed({
        messages: [root, { type: "message", ts: "1.0" }],
        has_more: false,
      })
    );
    expect(channels).toEqual(["C0EXAMPLE090"]);
    expect(counts).toEqual([1, 0]);
  });

  test("leave unseen items unknown when history has more", async () => {
    const { counts } = await countsWith(
      Effect.succeed({ messages: [root], has_more: true })
    );
    expect(counts).toEqual([1, null]);
  });

  test("leave counts unknown when history fails", async () => {
    const { counts } = await countsWith(
      Effect.fail(new OutcomeUnknown({ reason: "ratelimited" }))
    );
    expect(counts).toEqual([null, null]);
  });

  test("never queue for the shared history budget", async () => {
    const { waits } = await countsWith(
      Effect.succeed({ messages: [], has_more: false })
    );
    expect(waits).toEqual([0]);
  });

  test("never wait on a slow history read", async () => {
    const { counts } = await countsWith(Effect.never);
    expect(counts).toEqual([null, null]);
  });
});

test("rows Slack keeps archived come back marked archived after the open ones", async () => {
  const { surfaces } = surfacesWith(
    Effect.succeed({ messages: [], has_more: false }),
    { items: [{ id: "Rec0ARCHIVED", fields: [] }] }
  );
  const content = await surfaces
    .tasks(list)
    .pipe(Effect.provide(TestContext.TestContext), Effect.runPromise);
  expect(
    content.tasks.map((task) => `${task.id}:${task.archived === true}`)
  ).toEqual(["Rec0EXAMPLE032:false", "Rec0OTHER:false", "Rec0ARCHIVED:true"]);
});
