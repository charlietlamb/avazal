import { isDeepStrictEqual } from "node:util";
import { Effect } from "effect";
import type { TimelineResult } from "../src/read";
import type { ScenarioStep } from "./corpus/scenario";
import { isTrustedLink } from "./projection/projection-schema";
import type { makeScenarioProjection } from "./projection/scenario-projection";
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

const compare = (
  check: string,
  expected: unknown,
  actual: unknown,
  pass: boolean
) => ({ check, expected, actual, pass });
const failure = (check: string, expected: unknown, error: unknown) =>
  compare(check, expected, { error }, false);
const setEquals = (left: readonly string[], right: readonly string[]) =>
  isDeepStrictEqual(new Set(left), new Set(right));
const groupKey = (members: readonly string[]) =>
  JSON.stringify([...members].sort());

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
      link.tier === "absent"
        ? active.length === 0
        : link.tier === "rejected"
          ? active.length === 0 && refs.some((ref) => ref.tier === "rejected")
          : active.some((ref) => ref.tier === link.tier);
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
        setEquals(memberships.map(groupKey), expected.workItems.map(groupKey))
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

const comparePage = (
  check: string,
  expected: Page["expect"],
  actual: {
    subjects: readonly string[];
    hasMore: boolean;
    memberships?: readonly (readonly string[])[];
  }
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

export const makeScenarioReads = <E, R>(
  { operations }: ScenarioHttp,
  snapshot: (asOf?: number) => Effect.Effect<Snapshot, E, R>
) => {
  const nativeCursors = new Map<string, { person: string; cursor: string }>();
  const groupedCursors = new Map<string, GroupedCursor>();

  const checkpoint = (expect: Checkpoint) =>
    Effect.gen(function* () {
      const projected = yield* snapshot();
      const chains = yield* Effect.forEach(expect.chains ?? [], (expected) =>
        Effect.gen(function* () {
          const { ref } = expected;
          const check = `native.chain:${ref}`;
          const result = yield* capture(
            operations.chain({ payload: { ref, format: "detailed" } })
          );
          const subjects =
            "value" in result
              ? result.value.items.map((event) => event.subject)
              : [];
          const native =
            "value" in result
              ? compare(
                  check,
                  expected,
                  { ...result.value, subjects },
                  !result.value.truncated &&
                    setEquals(subjects, expected.subjects)
                )
              : failure(check, expected, result.error);
          const root =
            "value" in result
              ? (result.value.items.find(({ id }) => id === ref)?.subject ??
                ref)
              : ref;
          const actual = projectedChain(projected, root, subjects);
          return [
            native,
            compare(
              `projected.chain:${ref}`,
              expected,
              actual,
              setEquals(actual.subjects, expected.subjects)
            ),
          ];
        })
      );
      const reads = yield* Effect.all([
        ...(expect.searches ?? []).map((expected) =>
          compareRead(
            `native.search:${expected.query}`,
            expected,
            operations.search({
              payload: {
                query: expected.query,
                format: "detailed",
                limit: 100,
              },
            }),
            (result) => {
              const subjects = result.items.map((event) => event.subject);
              return {
                actual: { ...result, subjects },
                pass:
                  result.nextCursor === null &&
                  setEquals(subjects, expected.subjects),
              };
            }
          )
        ),
        ...(expect.people ?? []).map((expected) =>
          compareRead(
            `native.people:${expected.query}`,
            expected,
            operations.people({ payload: { query: expected.query } }),
            (result) => {
              const personIds = result.items.map(({ id }) => id);
              return {
                actual: { ...result, personIds },
                pass: setEquals(personIds, expected.personIds),
              };
            }
          )
        ),
        ...(expect.agentRuns ?? []).map((expected) =>
          compareRead(
            `native.agentRun:${expected.subject}`,
            expected,
            operations.search({
              payload: {
                subject: expected.subject,
                type: "agent.session.completed",
                format: "detailed",
                limit: 1,
              },
            }),
            (result) => {
              const data = result.items[0]?.data;
              const pass =
                data?.inputTokens === expected.inputTokens &&
                data?.outputTokens === expected.outputTokens &&
                data?.tokenCostUsd === expected.tokenCostUsd;
              return { actual: result, pass };
            }
          )
        ),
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
        operations.timeline({
          payload: {
            person: step.personId,
            cursor: previous?.cursor,
            limit: step.limit,
            format: "detailed",
          },
        })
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
      const nativePages = [...(previous?.nativePages ?? [])];
      if (!previous) {
        let cursor: string | undefined;
        do {
          const read = yield* capture(
            operations.timeline({
              payload: {
                person: step.personId,
                cursor,
                limit: 100,
                format: "detailed",
              },
            })
          );
          if ("error" in read) {
            return compare(
              check,
              step.expect,
              { error: read.error, nativePages },
              false
            );
          }
          if (
            read.value.nextCursor !== null &&
            nativePages.some(
              (page) => page.nextCursor === read.value.nextCursor
            )
          ) {
            return compare(
              check,
              step.expect,
              {
                repeatedCursor: read.value.nextCursor,
                nativePages: [...nativePages, read.value],
              },
              false
            );
          }
          nativePages.push(read.value);
          cursor = read.value.nextCursor ?? undefined;
        } while (cursor !== undefined);
      }
      const workBySubject = new Map(
        projected.workItems.flatMap((work) =>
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
      for (const item of nativePages.flatMap(({ items }) => items)) {
        const work = workBySubject.get(item.ref);
        const id = work?.id ?? item.ref;
        if (!groups.has(id)) {
          groups.set(id, {
            representative: item,
            members: work?.members ?? [item.ref],
          });
        }
      }
      const offset = previous?.offset ?? 0;
      const next = offset + step.limit;
      const groupsOnPage = [...groups.values()].slice(offset, next);
      const hasMore = next < groups.size;
      if (hasMore) {
        groupedCursors.set(step.id, {
          person: step.personId,
          offset: next,
          revision: projected.revision,
          nativePages,
        });
      }
      return comparePage(check, step.expect, {
        ...{ revision: projected.revision, nativePages, groups: groupsOnPage },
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
      ).pipe(Effect.withSpan("ScenarioReads.page")),
  };
};
