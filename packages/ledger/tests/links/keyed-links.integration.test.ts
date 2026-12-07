import { expect } from "bun:test";
import { it } from "@avazal/testing/effect-test";
import { sql } from "drizzle-orm";
import { Effect, Layer } from "effect";
import { EventStoreLive } from "../../src/store/event-store-live";
import { live, type NoteOptions, note } from "../support/notes";
import { linkerServices, linkUp } from "../support/test-linker";
import {
  append,
  execute,
  rows,
  seedSource,
  withStore,
} from "../support/test-store";

const SOURCE = "src_keyed";
const REPO = "acme/app";
const PULL = `github:${REPO}/pull/7`;
const SHA = "abc1234def";
const COMMIT = `github:${REPO}/commit/${SHA}`;
const TICKET = "linear:ENG-38";
const AT = Date.parse("2026-12-01T12:00:00Z");

const linkerLayer = withStore(Layer.merge(EventStoreLive, linkerServices));

const minutes = (n: number) => new Date(AT + n * 60_000).toISOString();

const add = (org: string, key: string, options: NoteOptions) =>
  append(org, live(SOURCE, [note(key, { logicalId: key, ...options })]));

const merged = (org: string) =>
  add(org, "merged", {
    subject: PULL,
    type: "github.pull_request.merged",
    occurredAt: minutes(0),
    data: { repo: REPO, state: "merged", mergeCommitSha: SHA },
    refs: [{ to: COMMIT, rel: "merged_as" }],
  });

const TS = `${AT / 1000}.000100`;
const CITATION = `slack:C1:${TS}`;

const message = (org: string, key: string, at: number, type?: string) =>
  add(org, key, {
    subject: CITATION,
    type: type ?? "slack.message.posted",
    occurredAt: minutes(at),
    text: "Looks like ENG-38 again",
    data: { channel: "C1", ts: TS },
  });

const ticket = (org: string, at: number) =>
  add(org, "ticket", {
    subject: TICKET,
    type: "linear.issue.updated",
    occurredAt: minutes(at),
    data: { key: "ENG-38", state: "started", createdAt: minutes(-600) },
  });

const linksTo = (org: string, to: string) =>
  rows<{ subject: string; rel: string }>(sql`
    select e.subject, g.rel from ledger.edges g
    join ledger.events e on e.org_id = g.org_id and e.id = g.from_ref
    where g.org_id = ${org} and g.to_ref = ${to} and g.origin = 'log' and g.until_seq is null
    order by e.subject, g.rel`);

it.live(linkerLayer)("keyed links", (test) => {
  test.effect(
    "a merge commit and its deploy join the PR by sha however far apart they land",
    () =>
      Effect.gen(function* () {
        const org = "org_keyed_sha";
        yield* seedSource(org, SOURCE);
        yield* merged(org);
        yield* add(org, "commit", {
          subject: COMMIT,
          type: "github.commit.pushed",
          occurredAt: minutes(40),
          data: { repo: REPO, sha: SHA, branch: "main" },
        });
        yield* add(org, "deploy", {
          subject: `github:${REPO}/deployments/5`,
          type: "github.deployment.created",
          occurredAt: minutes(180),
          data: { repo: REPO, sha: SHA, environment: "production" },
          refs: [{ to: COMMIT, rel: "ships" }],
        });
        yield* linkUp(org);
        expect(yield* linksTo(org, PULL)).toEqual([
          { subject: COMMIT, rel: "child_of" },
          { subject: `github:${REPO}/deployments/5`, rel: "ships" },
        ]);
      })
  );

  test.effect(
    "a ticket recorded after it was cited links back to the earlier citation",
    () =>
      Effect.gen(function* () {
        const org = "org_keyed_later";
        yield* seedSource(org, SOURCE);
        yield* message(org, "cite", 0);
        yield* linkUp(org);
        expect(yield* linksTo(org, TICKET)).toEqual([]);
        yield* ticket(org, 120);
        yield* linkUp(org);
        expect(yield* linksTo(org, TICKET)).toEqual([
          { subject: CITATION, rel: "mentions" },
        ]);
      })
  );

  test.effect("a deleted message drops the links it made", () =>
    Effect.gen(function* () {
      const org = "org_keyed_deleted";
      const key = `C1:${TS}`;
      yield* seedSource(org, SOURCE);
      yield* ticket(org, -60);
      yield* message(org, `${SOURCE}:${key}`, 0);
      yield* linkUp(org);
      expect((yield* linksTo(org, TICKET)).length).toBe(1);
      yield* execute(sql`
        insert into ledger.erasures (org_id, scope, key, generation, source_id, erased_at)
        values (${org}, 'message', ${key}, 1, ${SOURCE}, now())`);
      yield* message(org, "gone", 5, "slack.message.deleted");
      yield* linkUp(org);
      expect(yield* linksTo(org, TICKET)).toEqual([]);
    })
  );
});
