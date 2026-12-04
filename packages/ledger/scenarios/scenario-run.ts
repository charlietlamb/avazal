import { Effect } from "effect";
import { timed } from "../bench/measure";
import type { LedgerEvent } from "../src/event";
import type { Scenario, ScenarioStep } from "./corpus/scenario";
import type { LinkerInput, LinkerResult, Mode } from "./linker/linker-contract";
import { makeScenarioProjection } from "./projection/scenario-projection";
import { checkSignals, compare } from "./scenario-checks";
import type { ScenarioHttp } from "./scenario-http";
import type { makeScenarioIngest } from "./scenario-ingest";
import { assignPerson, seedPeople } from "./scenario-ledger";
import { makeScenarioReads } from "./scenario-reads";
import { type Accepted, makeTriggerProbe } from "./scenario-trigger";

interface RunOptions<E> {
  readonly context: readonly LedgerEvent[];
  readonly http: ScenarioHttp;
  readonly ingest: Effect.Effect.Success<ReturnType<typeof makeScenarioIngest>>;
  readonly link: (input: LinkerInput) => Effect.Effect<LinkerResult, E>;
  readonly modes: readonly Mode[];
  readonly orgId: string;
  readonly run: string;
}

const makeMode = <E>(options: RunOptions<E>, scenario: Scenario, mode: Mode) =>
  Effect.gen(function* () {
    const scope = { run: options.run, scenario: scenario.id, mode };
    const projection = yield* makeScenarioProjection(
      `${scope.run}:${scope.scenario}:${mode}`
    );
    const triggers = yield* makeTriggerProbe(scope, scenario, options.orgId);
    const reads = makeScenarioReads(options.http, projection.snapshot);
    const previous = new Map<string, string>();
    const accepted: Accepted[] = [];
    let linker: LinkerResult = { assertions: [] };

    const processEvent = (current: Accepted, created: boolean) =>
      Effect.gen(function* () {
        let timing = 0;
        if (created) {
          accepted.push(current);
          yield* projection.recordEvent(current.event);
          const events = accepted.map(({ event }) => event);
          const linked = yield* timed(
            options.link({
              orgId: options.orgId,
              mode,
              events,
              members: scenario.members ?? [],
              context: options.context,
            })
          );
          timing = linked.ms;
          linker = appendScenarioAssertions(linked.value, events, previous);
          yield* projection.appendLinks(linker.assertions);
        }
        const snapshot = yield* projection.snapshot();
        const trigger = yield* triggers.evaluate(
          accepted,
          current,
          snapshot,
          created
        );
        return {
          trigger,
          linkerMs: timing,
          linkResult: created ? linker : undefined,
          snapshot,
        };
      });

    return {
      mode,
      processEvent,
      correctLink: (step: Extract<ScenarioStep, { kind: "correct-link" }>) =>
        Effect.gen(function* () {
          if (step.action === "confirm" && step.requiresProposal) {
            const { links } = yield* projection.snapshot();
            const proposed = links.some(
              (link) =>
                link.active &&
                link.tier === "inferred" &&
                link.fromSubject === step.from &&
                link.toSubject === step.to &&
                link.rel === step.rel
            );
            if (!proposed) {
              return { status: "skipped-no-proposal" as const };
            }
          }
          const revision = yield* projection.appendLink({
            from: step.from,
            to: step.to,
            rel: step.rel,
            op: step.action === "confirm" ? "assert" : "retract",
            tier: step.action === "reject" ? "rejected" : "confirmed",
            method: "human",
          });
          return { status: "applied" as const, revision };
        }),
      checkpoint: (
        step: Extract<ScenarioStep, { kind: "checkpoint" }>,
        people: ReadonlyMap<string, string>
      ) =>
        Effect.map(reads.checkpoint(step.expect), (reads) => [
          ...reads,
          ...checkSignals(
            step.expect,
            triggers,
            people,
            scenario.members,
            accepted,
            linker
          ),
        ]),
      page: reads.page,
      history: projection.history,
    };
  });

const appendScenarioAssertions = (
  result: LinkerResult,
  events: readonly LedgerEvent[],
  previous: Map<string, string>
): LinkerResult => {
  const subjects = new Map(
    events.flatMap(
      ({ id, subject }) =>
        [
          [id, subject],
          [subject, subject],
        ] as const
    )
  );
  const assertions = result.assertions.flatMap((assertion) => {
    const from = subjects.get(assertion.from);
    const to = subjects.get(assertion.to);
    if (!(from && to)) {
      return [];
    }
    const key = JSON.stringify([from, to, assertion.rel]);
    const { key: producerKey, ...fields } = assertion;
    const row = {
      ...fields,
      from,
      to,
      evidence: [
        ...fields.evidence,
        { producerKey, from: assertion.from, to: assertion.to },
      ],
    };
    const version = JSON.stringify([
      row.op,
      row.tier,
      row.confidence,
      row.method,
    ]);
    if (previous.get(key) === version) {
      return [];
    }
    previous.set(key, version);
    return [row];
  });
  return { ...result, assertions };
};

type ModeRunner<E> = Effect.Effect.Success<ReturnType<typeof makeMode<E>>>;

const deliverStep = <E>(
  options: RunOptions<E>,
  modes: readonly ModeRunner<E>[],
  step: Extract<ScenarioStep, { kind: "deliver" }>
) =>
  Effect.gen(function* () {
    const { value, ms } = yield* timed(options.ingest(step, options.run));
    const item = value.items[0];
    const checks = [
      compare("ingest.status", step.expected, item?.status ?? null),
    ];
    if (!item || item.status === "rejected") {
      return { delivery: item, httpMs: ms, checks };
    }
    if (item.event.organizationId !== options.orgId) {
      return yield* Effect.fail(
        new Error("Lab org does not match the API viewer")
      );
    }
    const outputs = yield* Effect.forEach(modes, ({ mode, processEvent }) =>
      timed(
        processEvent(
          { delivery: step.id, event: item.event },
          item.status === "created"
        )
      ).pipe(Effect.map((result) => ({ mode, ...result })))
    );
    return {
      delivery: item,
      transport: step.webhook ? "signed-webhook" : "api",
      httpMs: ms,
      checks,
      modes: outputs,
    };
  });

export const runScenario = <E>(options: RunOptions<E>, scenario: Scenario) =>
  Effect.gen(function* () {
    const members = scenario.members ?? [];
    yield* seedPeople(
      members.map((member) => ({ ...member, orgId: options.orgId }))
    );
    const people = new Map(
      members.flatMap(({ personId, actorKeys }) =>
        actorKeys.map((actor) => [actor, personId] as const)
      )
    );
    const modes = yield* Effect.forEach(options.modes, (mode) =>
      makeMode(options, scenario, mode)
    );

    const steps = yield* Effect.forEach(scenario.steps, (step) =>
      timed(
        Effect.gen(function* () {
          switch (step.kind) {
            case "deliver":
              return yield* deliverStep(options, modes, step);
            case "correct-identity":
              yield* assignPerson(options.orgId, step.actorKey, step.personId);
              people.set(step.actorKey, step.personId);
              return { actorKey: step.actorKey, personId: step.personId };
            case "correct-link":
              return yield* Effect.forEach(modes, ({ mode, correctLink }) =>
                Effect.map(correctLink(step), (correction) => ({
                  mode,
                  ...correction,
                }))
              );
            default:
              return yield* Effect.forEach(modes, (run) =>
                timed(
                  step.kind === "checkpoint"
                    ? run.checkpoint(step, people)
                    : run.page(step)
                ).pipe(
                  Effect.map(({ ms, value }) => ({
                    mode: run.mode,
                    ms,
                    checks: value,
                  }))
                )
              );
          }
        })
      ).pipe(
        Effect.map(({ value, ms }) => ({
          id: step.id,
          kind: step.kind,
          ms,
          value,
        }))
      )
    );
    const history = yield* Effect.forEach(modes, ({ mode, history }) =>
      Effect.map(history(), (rows) => ({ mode, rows }))
    );
    return { id: scenario.id, title: scenario.title, steps, history };
  });
