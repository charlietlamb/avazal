import { expect } from "bun:test";
import {
  Connections,
  ConnectionsLive,
} from "@avazal/agents/repositories/connections";
import { RunStoreLive } from "@avazal/agents/repositories/run-store";
import { HarnessesLive } from "@avazal/agents/services/harnesses";
import { RunWakeLive } from "@avazal/agents/services/run-wake";
import { Database } from "@avazal/db/client";
import { WorkspaceCryptoMemoryKmsLive } from "@avazal/db/keys/workspace-crypto-memory-kms-live";
import { githubDelivery, githubInstallation } from "@avazal/db/schema";
import { seedOrganization } from "@avazal/db/testing/fixtures";
import { TestDatabase } from "@avazal/db/testing/test-database";
import { GithubEvent } from "@avazal/schema/ambient/triggers/github-event";
import {
  type GithubRepositoryId,
  type GithubWhen,
  NEW_GITHUB,
} from "@avazal/schema/ambient/triggers/github-when";
import { ANY } from "@avazal/schema/ambient/triggers/selection";
import {
  type TriggerSource,
  whenOf,
} from "@avazal/schema/ambient/triggers/trigger";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { FetchHttpClient } from "@effect/platform";
import { ConfigProvider, Effect, Layer, Schema } from "effect";
import { ambientDedupOf } from "../src/domain/jobs";
import { AmbientQueue } from "../src/ports/ambient-queue";
import { EventFit } from "../src/ports/event-fit";
import { GithubEventsLive } from "../src/repositories/github-events";
import { TriggerStoreLive } from "../src/repositories/trigger-store";
import {
  GithubTriggerIntake,
  GithubTriggerIntakeLive,
} from "../src/services/github-trigger-intake";
import { Triggers, TriggersLive } from "../src/services/triggers";
import { RecordedDescribeLive } from "./support/recorded-describer";
import { StoredNoticesLive } from "./support/stored-notices";

const fired: { triggerId: string; deliveryId: string; dedup: string }[] = [];
const fitted: number[] = [];

const RecordingQueue = Layer.succeed(AmbientQueue, {
  enqueue: (jobs) =>
    Effect.sync(() => {
      for (const job of jobs) {
        if (job._tag === "FireTrigger" && job.fired._tag === "Github") {
          fired.push({
            triggerId: job.triggerId,
            deliveryId: job.fired.event.deliveryId,
            dedup: ambientDedupOf(job, 0, (key) => key).id,
          });
        }
      }
    }),
});

const KeepAll = Layer.succeed(EventFit, {
  keep: (triggers) =>
    Effect.sync(() => {
      fitted.push(triggers.length);
      return triggers;
    }),
});

const IntakeTestLive = GithubTriggerIntakeLive.pipe(
  Layer.provide(GithubEventsLive),
  Layer.provide(RecordingQueue),
  Layer.provide(KeepAll),
  Layer.provideMerge(
    TriggersLive.pipe(
      Layer.provide(StoredNoticesLive),
      Layer.provide(RecordedDescribeLive),
      Layer.provideMerge(TriggerStoreLive),
      Layer.provideMerge(RunStoreLive.pipe(Layer.provideMerge(RunWakeLive))),
      Layer.provideMerge(ConnectionsLive),
      Layer.provide(HarnessesLive),
      Layer.provide(FetchHttpClient.layer),
      Layer.provideMerge(WorkspaceCryptoMemoryKmsLive)
    )
  ),
  Layer.provideMerge(TestDatabase),
  Layer.provide(
    Layer.setConfigProvider(
      ConfigProvider.fromMap(
        new Map([["AGENTS_SCRIPTED_HARNESS", "true"]])
      ).pipe(ConfigProvider.orElse(ConfigProvider.fromEnv))
    )
  )
);

const encodeEvent = Schema.encodeSync(GithubEvent);

const repo = (id: string) => id as GithubRepositoryId;

const event = (
  slug: string,
  deliveryId: string,
  patch: Partial<GithubEvent> = {}
): GithubEvent =>
  ({
    family: "pullRequests",
    event: "merged",
    deliveryId,
    installationId: `inst_${slug}`,
    repositoryId: repo("42"),
    repositoryName: "acme/api",
    branch: "main",
    number: 9,
    title: "Fix checkout",
    url: "https://github.com/acme/api/pull/9",
    actor: { login: "dependabot[bot]", type: "Bot" },
    draft: false,
    external: false,
    ...patch,
  }) as GithubEvent;

const install = (slug: string, organizationId: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(githubInstallation).values({
        id: `inst_${slug}`,
        organizationId,
        githubOwnerId: "1",
        repositoryIds: ["42"],
        boundAt: new Date(),
      })
    )
  );

const deliver = (fact: GithubEvent) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db.insert(githubDelivery).values({
        id: fact.deliveryId,
        event: "pull_request",
        installationId: fact.installationId,
        repositoryId: fact.repositoryId,
        facts: { trigger: encodeEvent(fact) },
        receivedAt: new Date(),
      })
    )
  );

const watch = (
  admin: Member,
  name: string,
  source: TriggerSource,
  enabled = true
) =>
  Effect.gen(function* () {
    const key = yield* Effect.flatMap(Connections, (keys) =>
      keys.connect(admin, {
        _tag: "PasteKey",
        key: "fake_secret_value_123",
        shared: true,
      })
    );
    const triggers = yield* Triggers;
    const created = yield* triggers.create(admin, {
      name,
      scope: "team",
      when: whenOf(source),
      agent: { _tag: "Connected", connectionId: key.id, targetId: "demo" },
      prompt: "Post a changelog entry.",
    });
    if (!enabled) {
      yield* triggers.toggle(admin, created.id, false);
    }
    return created.id;
  });

const github = (patch: Partial<GithubWhen>): GithubWhen => ({
  ...NEW_GITHUB,
  ...patch,
});

const firedFor = (deliveryId: string) =>
  fired.filter((fire) => fire.deliveryId === deliveryId);

it.live(IntakeTestLive)("github trigger intake", (it) => {
  it.effect(
    "a stored delivery fires each watching trigger once, keyed by delivery",
    () =>
      Effect.gen(function* () {
        const slug = "gh-intake-fires";
        const admin = yield* seedOrganization(slug);
        const outsider = yield* seedOrganization(`${slug}-x`);
        yield* install(slug, admin.organizationId);
        const merged = yield* watch(
          admin,
          "Merged",
          github({ pullRequests: { _tag: "Only", values: ["merged"] } })
        );
        const anyActivity = yield* watch(admin, "Any PR", github({}));
        yield* watch(
          admin,
          "Opened only",
          github({ pullRequests: { _tag: "Only", values: ["opened"] } })
        );
        yield* watch(
          admin,
          "Other repo",
          github({ repositories: { _tag: "Only", values: [repo("99")] } })
        );
        yield* watch(admin, "Paused", github({}), false);
        yield* watch(admin, "Slack", {
          _tag: "Message",
          events: ANY,
          conditions: [],
        });
        yield* watch(outsider, "Outsider", github({}));

        const fact = event(slug, "0b6c1f0e-0000-4000-8000-000000000001");
        yield* deliver(fact);
        const intake = yield* GithubTriggerIntake;
        yield* intake.process(fact.deliveryId);
        yield* intake.process(fact.deliveryId);

        const fires = firedFor(fact.deliveryId);
        expect(new Set(fires.map(({ triggerId }) => triggerId))).toEqual(
          new Set([merged, anyActivity])
        );
        expect(new Set(fires.map(({ dedup }) => dedup)).size).toBe(2);
      })
  );

  it.effect(
    "a repository the installation no longer covers fires nothing",
    () =>
      Effect.gen(function* () {
        const slug = "gh-intake-uncovered";
        const admin = yield* seedOrganization(slug);
        yield* install(slug, admin.organizationId);
        yield* watch(admin, "Any PR", github({}));
        const fact = event(slug, "0b6c1f0e-0000-4000-8000-000000000002", {
          repositoryId: repo("77"),
        });
        yield* deliver(fact);
        const before = fitted.length;
        yield* (yield* GithubTriggerIntake).process(fact.deliveryId);
        expect(firedFor(fact.deliveryId)).toEqual([]);
        expect(fitted.length).toBe(before);
      })
  );

  it.effect("an unknown delivery fires nothing", () =>
    Effect.gen(function* () {
      const deliveryId = "0b6c1f0e-0000-4000-8000-000000000003";
      yield* (yield* GithubTriggerIntake).process(deliveryId);
      expect(firedFor(deliveryId)).toEqual([]);
    })
  );
});
