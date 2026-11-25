import { expect } from "bun:test";
import { LinearFake } from "@avazal/fakes/linear/linear-fake";
import { Member } from "@avazal/schema/principal";
import { refKey } from "@avazal/schema/refs/object-ref";
import { parseRef } from "@avazal/schema/refs/parse-ref";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { linearIssueUrl } from "@avazal/schema/refs/parsers/linear";
import { it } from "@avazal/testing/effect-test";
import { Effect, Layer, Option, Redacted } from "effect";
import { LinearConnections } from "../src/repositories/linear-connections";
import { makeLinearObjectKind } from "../src/repositories/linear-object-kind";
import { LinearTestLayer } from "./linear-test-layer";

const viewer = Member.make({
  userId: Member.fields.userId.make("user-1"),
  organizationId: Member.fields.organizationId.make("org-1"),
  memberId: Member.fields.memberId.make("member-1"),
  role: "member",
});

const connected = (connected: boolean) =>
  Layer.effect(
    LinearConnections,
    Effect.map(LinearFake, (fake) =>
      LinearConnections.of({
        access: () =>
          Effect.succeed(
            connected
              ? Option.some({
                  token: Redacted.make(fake.grantToken()),
                  workspace: fake.workspace,
                })
              : Option.none()
          ),
        connect: () => Effect.die("unused"),
        disconnect: () => Effect.void,
        forget: () => Effect.void,
        organizationsOf: () => Effect.succeed([]),
        workspace: () => Effect.succeedNone,
      })
    )
  );

const refsOf = (...urls: string[]) =>
  urls.flatMap((url) => parseRef(url) ?? []) as [
    NonNullable<ReturnType<typeof parseRef>>,
    ...NonNullable<ReturnType<typeof parseRef>>[],
  ];

it.layer(connected(true).pipe(Layer.provideMerge(LinearTestLayer)))(
  "Linear object kind",
  (it) => {
    it.effect(
      "resolves the connected workspace's links and lin_ ids in one lookup",
      () =>
        Effect.gen(function* () {
          const kind = yield* makeLinearObjectKind;
          const refs = refsOf(
            linearIssueUrl("fake", "ENG-2"),
            objectUrl("lin_ENG-1"),
            linearIssueUrl("other", "ENG-1"),
            linearIssueUrl("fake", "ENG-99")
          );
          expect(refs.every(kind.owns)).toBe(true);
          const found = yield* kind.resolve(viewer, refs);
          expect([...found.keys()].sort()).toEqual(
            [refKey(refs[0]), refKey(refs[1] ?? refs[0])].sort()
          );
          expect(found.get(refKey(refs[0]))).toMatchObject({
            _tag: "LinearIssue",
            id: "lin_ENG-2",
            identifier: "ENG-2",
            url: "https://linear.app/fake/issue/ENG-2",
            title: "Export hangs on large CSVs",
            state: { name: "In Progress", type: "started" },
            priority: 1,
            assignee: "Alice",
          });
        })
    );

    it.effect("answers identifier-shaped searches with an exact id", () =>
      Effect.gen(function* () {
        const kind = yield* makeLinearObjectKind;
        expect(yield* kind.search(viewer, " eng-2 ", 5)).toEqual(["lin_ENG-2"]);
        expect(yield* kind.search(viewer, "export", 5)).toEqual([]);
      })
    );
  }
);

it.layer(connected(false).pipe(Layer.provideMerge(LinearTestLayer)))(
  "Linear object kind without a connection",
  (it) => {
    it.effect("leaves every Linear link unresolved", () =>
      Effect.gen(function* () {
        const kind = yield* makeLinearObjectKind;
        const found = yield* kind.resolve(
          viewer,
          refsOf(linearIssueUrl("fake", "ENG-2"))
        );
        expect(found.size).toBe(0);
      })
    );
  }
);
