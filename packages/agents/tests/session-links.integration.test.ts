import { expect } from "bun:test";
import { foldAll } from "@avazal/schema/agents/runs/fold";
import { linkedSessionsIn } from "@avazal/schema/agents/runs/session-links";
import { emptyTranscript } from "@avazal/schema/agents/runs/transcript";
import type { Member } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { Effect, Option, Redacted } from "effect";
import { Connections } from "../src/repositories/connections";
import { RunStore } from "../src/repositories/run-store";
import { RunControl } from "../src/services/run-control";
import { SessionLinks } from "../src/services/session-links";
import { AgentsTestLive, startRun, tenancy } from "./support/agents-test-live";
import {
  ROUTINE_FIRE_URL,
  ROUTINE_SESSION,
  ROUTINE_TOKEN,
} from "./support/routine-fake";

const PR_URL = "https://github.com/northwind/app/pull/42";

const connectRoutine = (member: Member, fireUrl = ROUTINE_FIRE_URL) =>
  Effect.flatMap(Connections, (connections) =>
    connections.connect(member, {
      _tag: "PasteRoutine",
      fireUrl,
      token: Redacted.make(ROUTINE_TOKEN),
    })
  );

const pullFor = (body: string) => ({
  number: 42,
  state: "open" as const,
  title: "Fix the invite link copy",
  url: PR_URL,
  sessions: linkedSessionsIn(body),
});

const rowOf = (runId: string) =>
  Effect.flatMap(RunStore, (store) =>
    Effect.map(store.row(runId), Option.getOrThrow)
  );

it.live(AgentsTestLive)("session links", (it) => {
  it.effect("a routine connection is personal and checked by shape", () =>
    Effect.gen(function* () {
      const { alice, bob } = yield* tenancy("links-connect");
      const connection = yield* connectRoutine(alice);
      expect(connection.access).toEqual({
        _tag: "Routine",
        routineId: "trig_01test",
      });
      expect(connection.shared).toBe(false);
      const listed = yield* Effect.flatMap(Connections, (c) => c.list(bob));
      expect(listed.map(({ id }) => id)).not.toContain(connection.id);
      const wrong = yield* Effect.flip(
        connectRoutine(
          alice,
          "https://evil.test/v1/claude_code/routines/x/fire"
        )
      );
      expect(wrong._tag).toBe("AgentRejected");
    })
  );

  it.effect("a routine run waits for its PR, which fills the run card", () =>
    Effect.gen(function* () {
      const { alice, carol } = yield* tenancy("links-fill");
      const store = yield* RunStore;
      const control = yield* RunControl;
      const links = yield* SessionLinks;
      const { id } = yield* connectRoutine(alice);
      const run = yield* startRun(alice, id, "Fix the invite link copy");
      const started = yield* rowOf(run.id);
      expect(started).toMatchObject({
        externalId: ROUTINE_SESSION.id,
        externalUrl: ROUTINE_SESSION.url,
        state: "working",
        watch: false,
      });
      const reply = yield* Effect.flip(
        control.send(alice, run.id, {
          text: "Also fix docs",
          delivery: "queue",
        })
      );
      expect(reply._tag).toBe("AgentRejected");

      const body = `Closes #12\n\nGenerated in [Claude Code](${ROUTINE_SESSION.url})`;
      expect(yield* links.report(carol.organizationId, pullFor(body))).toEqual(
        []
      );
      expect(
        yield* links.report(alice.organizationId, pullFor("no link"))
      ).toEqual([]);
      expect(yield* links.report(alice.organizationId, pullFor(body))).toEqual([
        run.id,
      ]);
      expect(yield* links.report(alice.organizationId, pullFor(body))).toEqual(
        []
      );

      const events = yield* store.events(alice.organizationId, run.id, 0);
      const { parts } = foldAll(emptyTranscript, events);
      expect((yield* rowOf(run.id)).state).toBe("done");
      expect(parts.find((part) => part._tag === "Report")).toMatchObject({
        status: "done",
        summary: "Fix the invite link copy",
        outcomes: [{ label: "Pull request #42", url: PR_URL }],
      });
      expect(parts.some((part) => part._tag === "PullRequest")).toBe(true);
    })
  );
});
