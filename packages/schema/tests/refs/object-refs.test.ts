import { expect, test } from "bun:test";
import {
  Member,
  MemberId,
  OrganizationId,
  UserId,
} from "@avazal/schema/principal";
import { refKey } from "@avazal/schema/refs/object-ref";
import type { ObjectSummary } from "@avazal/schema/refs/object-summary";
import { Effect, Layer, Logger } from "effect";
import { type ObjectKindShape, ObjectKinds } from "../../src/refs/object-kinds";
import { ObjectRefs, ObjectRefsLive } from "../../src/refs/object-refs";

const viewer = Member.make({
  userId: UserId.make("user"),
  organizationId: OrganizationId.make("org"),
  memberId: MemberId.make("member"),
  role: "member",
});

const thread: ObjectSummary = {
  _tag: "MailThread",
  id: "mthr_quick",
  url: "https://avazal.test/mail/mthr_quick",
  title: "Quarterly plan",
  lastAt: new Date(0),
};

const kind = (search: ObjectKindShape["search"]): ObjectKindShape => ({
  owns: () => true,
  resolve: () =>
    Effect.succeed(
      new Map([
        [
          refKey({
            _tag: "Avazal",
            id: thread.id,
            message: null,
            thread: null,
          }),
          thread,
        ],
      ])
    ),
  search,
});

test("a kind that times out is logged and the other kinds still return", async () => {
  const messages: unknown[] = [];
  const capture = Logger.replace(
    Logger.defaultLogger,
    Logger.make(({ message }) => {
      messages.push(message);
    })
  );
  const kinds = Layer.succeed(ObjectKinds, [
    kind(() => Effect.never),
    kind(() => Effect.succeed(["mthr_quick"])),
  ]);

  const results = await Effect.gen(function* () {
    const refs = yield* ObjectRefs;
    return yield* refs.search(viewer, "quarterly", 5);
  }).pipe(
    Effect.provide(ObjectRefsLive.pipe(Layer.provide(kinds))),
    Effect.provide(capture),
    Effect.runPromise
  );

  expect(results).toEqual([thread]);
  expect(messages.flat()).toContain("ObjectRefs.search kind timed out");
});
