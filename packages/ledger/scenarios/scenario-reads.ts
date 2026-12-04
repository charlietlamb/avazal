import { isDeepStrictEqual } from "node:util";
import { Effect, Option, Stream } from "effect";
import type { LedgerEvent } from "../src/event";
import type { TimelineResult } from "../src/read";
import type { ScenarioStep } from "./corpus/scenario";
import { isTrustedLink } from "./projection/projection-schema";
import type { makeScenarioProjection } from "./projection/scenario-projection";
import { compare } from "./scenario-checks";
import type { ScenarioHttp } from "./scenario-http";

type Checkpoint = Extract<ScenarioStep, { kind: "checkpoint" }>["expect"];
type Page = Extract<ScenarioStep, { kind: "page" }>;
type Projection = Effect.Effect.Success<
  ReturnType<typeof makeScenarioProjection>
>;
type Snapshot = Effect.Effect.Success<ReturnType<Projection["snapshot"]>>;
type NativePage = typeof TimelineResult.Type;

interface GroupedCursor {
  readonly nativePages: readonly NativePage[];
  readonly offset: number;
  readonly person: string;
  readonly revision: number;
}

const failure = (check: string, expected: unknown, error: unknown) =>
  compare(check, expected, { error }, false);
const setEquals = (left: readonly string[], right: readonly string[]) =>
  isDeepStrictEqual(new Set(left), new Set(right));
const groupKey = (members: readonly string[]) =>
  JSON.stringify([...members].sort());

const matchesSubjects = (
  subjects: readonly string[],
  expected:
    | NonNullable<Checkpoint["chains"]>[number]
    | NonNullable<Checkpoint["searches"]>[number]
) => {
  const found = new Set(subjects);
  return (
    expected.subjects.every((subject) => found.has(subject)) &&
    !(expected.excludeSubjects ?? []).some((subject) => found.has(subject))
  );
};

const capture = <A, E, R>(read: Effect.Effect<A, E, R>) =>
  read.pipe(
    Effect.match({
      onFailure: (error) => ({ error }),
      onSuccess: (value) => ({ value }),
    })
  );

const compareRead = <A, E, R>(
  check: string,
  expected: unknown,
  read: Effect.Effect<A, E, R>,
  inspect: (result: A) => { actual: unknown; pass: boolean }
) =>
  capture(read).pipe(
    Effect.map((result) => {
      if ("error" in result) {
        return failure(check, expected, result.error);
      }
      const { actual, pass } = inspect(result.value);
      return compare(check, expected, actual, pass);
    })
  );

const projectionChecks = (expected: Checkpoint, snapshot: Snapshot) => {
  const checks = (expected.links ?? []).map((link) => {
    const refs = snapshot.links.filter(
      ({ fromSubject, toSubject, rel }) =>
        fromSubject === link.from && toSubject === link.to && rel === link.rel
    );
    const active = refs.filter((ref) => ref.active);
    const pass =
      link.tier === "rejected"
        ? active.length === 0 && refs.some((ref) => ref.tier === "rejected")
        : (link.tier === "absent" && active.length === 0) ||
          active.some((ref) => ref.tier === link.tier);
    return compare(
      `projected.link:${link.from}:${link.rel}:${link.to}`,
      link,
      { revision: snapshot.revision, refs },
      pass
    );
  });
  if (expected.workItems) {
    const memberships = snapshot.workItems.map(({ members }) => members);
    checks.push(
      compare(
        "projected.workItems",
        expected.workItems,
        { ...snapshot, memberships },
        isDeepStrictEqual(
          memberships.map(groupKey).sort(),
          expected.workItems.map(groupKey).sort()
        )
      )
    );
  }
  return checks;
};

const projectedChain = (
  snapshot: Snapshot,
  root: string,
  nativeSubjects: readonly string[]
) => {
  const known = new Set([
    ...nativeSubjects,
    ...snapshot.workItems.flatMap(({ members, sharedTouches }) => [
      ...members,
      ...sharedTouches,
    ]),
  ]);
  const trusted = snapshot.links.filter(
    (ref) =>
      isTrustedLink(ref) &&
      ref.rel !== "mentions" &&
      known.has(ref.fromSubject) &&
      known.has(ref.toSubject)
  );
  const visited = new Set(known.has(root) ? [root] : []);
  for (const subject of visited) {
    for (const { fromSubject, toSubject } of trusted) {
      if (fromSubject === subject) {
        visited.add(toSubject);
      } else if (toSubject === subject) {
        visited.add(fromSubject);
      }
    }
  }
  return {
    revision: snapshot.revision,
    subjects: [...visited],
    refs: trusted.filter(
      ({ fromSubject, toSubject }) =>
        visited.has(fromSubject) && visited.has(toSubject)
    ),
  };
};

const comparePage = <A extends Page["expect"]>(
  check: string,
  expected: Page["expect"],
  actual: A
) =>
  compare(
    check,
    expected,
    actual,
    actual.hasMore === expected.hasMore &&
      isDeepStrictEqual(actual.subjects, expected.subjects) &&
      (expected.memberships === undefined ||
        isDeepStrictEqual(
          actual.memberships?.map(groupKey),
          expected.memberships.map(groupKey)
        ))
  );

const groupTimeline = (snapshot: Snapshot, pages: readonly NativePage[]) => {
  const bySubject = new Map(
    snapshot.workItems.flatMap((work) =>
      work.members.map((member) => [member, work] as const)
    )
  );
  const groups = new Map<
    string,
    {
      representative: NativePage["items"][number];
      members: readonly string[];
    }
  >();
  for (const item of pages.flatMap(({ items }) => items)) {
    const work = bySubject.get(item.ref);
    const key = work?.id ?? item.ref;
    if (!groups.has(key)) {
      groups.set(key, {
        representative: item,
        members: work?.members ?? [item.ref],
      });
    }
  }
  return [...groups.values()];
};

const eventSubjects = (items: readonly LedgerEvent[]) =>
  items.map(({ subject }) => subject);

const chainChecks = (
  operations: ScenarioHttp["operations"],
  projected: Snapshot,
  expected: NonNullable<Checkpoint["chains"]>[number]
) =>
  Effect.gen(function* () {
    const { ref } = expected;
    const check = `native.chain:${ref}`;
    const result = yield* capture(
      operations.chain({ payload: { ref, format: "detailed" } })
    );
    const native = "value" in result ? result.value : undefined;
    const subjects = eventSubjects(native?.items ?? []);
    const root = native?.items.find(({ id }) => id === ref)?.subject ?? ref;
    const actual = projectedChain(projected, root, subjects);
    return [
      "error" in result
        ? failure(check, expected, result.error)
        : compare(
            check,
            expected,
            { ...result.value, subjects },
            !result.value.truncated && matchesSubjects(subjects, expected)
          ),
      compare(
        `projected.chain:${ref}`,
        expected,
        actual,
        matchesSubjects(actual.subjects, expected)
      ),
    ];
  });

const nativeChecks = (
  operations: ScenarioHttp["operations"],
  expect: Checkpoint
) =>
  Effect.all([
    ...(expect.searches ?? []).map((expected) => {
      const { query } = expected;
      const read = operations.search({
        payload: { query, format: "detailed", limit: 100 },
      });
      return compareRead(`native.search:${query}`, expected, read, (result) => {
        const actualSubjects = eventSubjects(result.items);
        return {
          actual: { ...result, subjects: actualSubjects },
          pass:
            result.nextCursor === null &&
            matchesSubjects(actualSubjects, expected),
        };
      });
    }),
    ...(expect.people ?? []).map((expected) => {
      const { query } = expected;
      return compareRead(
        `native.people:${query}`,
        expected,
        operations.people({ payload: { query } }),
        (result) => {
          const personIds = result.items.map(({ id }) => id);
          return {
            actual: { ...result, personIds },
            pass: setEquals(personIds, expected.personIds),
          };
        }
      );
    }),
    ...(expect.agentRuns ?? []).map((expected) => {
      const { subject, ...tokens } = expected;
      const read = operations.search({
        payload: {
          subject,
          type: "agent.session.completed",
          format: "detailed",
          limit: 1,
        },
      });
      return compareRead(
        `native.agentRun:${subject}`,
        expected,
        read,
        (result) => ({
          actual: result,
          pass: Object.entries(tokens).every(
            ([key, value]) => result.items[0]?.data?.[key] === value
          ),
        })
      );
    }),
  ]);

export const makeScenarioReads = <E, R>(
  { operations }: ScenarioHttp,
  snapshot: (asOf?: number) => Effect.Effect<Snapshot, E, R>
) => {
  const nativeCursors = new Map<string, { person: string; cursor: string }>();
  const groupedCursors = new Map<string, GroupedCursor>();
  const timeline = (person: string, limit: number, cursor?: string) =>
    operations.timeline({
      payload: { person, limit, cursor, format: "detailed" },
    });
  const allTimeline = (person: string) =>
    Stream.paginateEffect(undefined as string | undefined, (cursor) =>
      timeline(person, 100, cursor).pipe(
        Effect.map(
          (page) => [page, Option.fromNullable(page.nextCursor)] as const
        )
      )
    ).pipe(
      Stream.runCollect,
      Effect.map((pages) => [...pages])
    );

  const checkpoint = (expect: Checkpoint) =>
    Effect.gen(function* () {
      const projected = yield* snapshot();
      const [chains, reads] = yield* Effect.all([
        Effect.forEach(expect.chains ?? [], (expected) =>
          chainChecks(operations, projected, expected)
        ),
        nativeChecks(operations, expect),
      ]);
      return [
        ...projectionChecks(expect, projected),
        ...chains.flat(),
        ...reads,
      ];
    }).pipe(Effect.withSpan("ScenarioReads.checkpoint"));

  const nativePage = (step: Page) =>
    Effect.gen(function* () {
      const check = `native.timeline:${step.id}`;
      const previous =
        step.after === undefined ? undefined : nativeCursors.get(step.after);
      if (step.after !== undefined && previous?.person !== step.personId) {
        return failure(check, step.expect, { missingCursor: step.after });
      }
      const read = yield* capture(
        timeline(step.personId, step.limit, previous?.cursor)
      );
      if ("error" in read) {
        return failure(check, step.expect, read.error);
      }
      const result = read.value;
      if (result.nextCursor !== null) {
        nativeCursors.set(step.id, {
          person: step.personId,
          cursor: result.nextCursor,
        });
      }
      return comparePage(check, step.expect, {
        ...result,
        subjects: result.items.map(({ ref }) => ref),
        hasMore: result.nextCursor !== null,
      });
    });

  const groupedPage = (step: Page) =>
    Effect.gen(function* () {
      const check = `projected.timeline:${step.id}`;
      const previous =
        step.after === undefined ? undefined : groupedCursors.get(step.after);
      if (step.after !== undefined && previous?.person !== step.personId) {
        return failure(check, step.expect, { missingCursor: step.after });
      }
      const projected = yield* snapshot(previous?.revision);
      const read = previous
        ? { value: previous.nativePages }
        : yield* capture(allTimeline(step.personId));
      if ("error" in read) {
        return failure(check, step.expect, read.error);
      }
      const nativePages = read.value;
      const groups = groupTimeline(projected, nativePages);
      const offset = previous?.offset ?? 0;
      const next = offset + step.limit;
      const groupsOnPage = groups.slice(offset, next);
      const hasMore = next < groups.length;
      if (hasMore) {
        groupedCursors.set(step.id, {
          person: step.personId,
          offset: next,
          revision: projected.revision,
          nativePages,
        });
      }
      return comparePage(check, step.expect, {
        revision: projected.revision,
        nativePages,
        groups: groupsOnPage,
        subjects: groupsOnPage.map(({ representative }) => representative.ref),
        memberships: groupsOnPage.map(({ members }) => members),
        hasMore,
      });
    });

  return {
    checkpoint,
    page: (step: Page) =>
      (step.groupBy === "work-item"
        ? groupedPage(step)
        : nativePage(step)
      ).pipe(
        Effect.map((comparison) => [comparison]),
        Effect.withSpan("ScenarioReads.page")
      ),
  };
};
