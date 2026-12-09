import { expect } from "bun:test";
import { personOf } from "@avazal/ledger/schema/person-of";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { client, Harness, workspaceSession } from "./support/harness";
import { addSource, appendEvents, call } from "./support/ledger-calls";

const SLACK = "slack:user:T1:UJOHN";
const GITHUB = "github:user:johnyeocx";

interface Entry {
  readonly accounts: readonly { readonly actor: string }[];
  readonly personId?: string;
}

const accountsOf = (items: readonly Entry[]) =>
  items
    .filter((entry) =>
      entry.accounts.some(({ actor }) => [SLACK, GITHUB].includes(actor))
    )
    .map((entry) => ({
      personId: entry.personId,
      actors: entry.accounts.map(({ actor }) => actor).toSorted(),
    }));

it.live(Harness, 120_000)("people merge", (it) => {
  it.effect(
    "makes two unlinked accounts one person, and unlinking splits them again",
    () =>
      Effect.gen(function* () {
        const send = yield* client;
        const session = yield* workspaceSession("merge-accounts@ledger.test");
        yield* addSource(session.orgId);
        yield* appendEvents(
          session,
          [SLACK, GITHUB].map((actor, n) => ({
            type: "note.added",
            subject: `note:${n}`,
            title: `Note ${n}`,
            actor,
            refs: [],
          }))
        );
        const directory = () =>
          Effect.map(call(send, "people.directory", {}, session), (response) =>
            accountsOf(response.body.items)
          );
        const merge = (from: string, into: string) =>
          call(send, "people.merge", { from, into }, session);
        const unlinkedOnly = [
          { personId: undefined, actors: [SLACK] },
          { personId: undefined, actors: [GITHUB] },
        ];

        expect((yield* merge("github:user:never-seen", SLACK)).status).toBe(
          404
        );
        expect((yield* merge(personOf(session.userId), GITHUB)).status).toBe(
          409
        );
        expect(yield* directory()).toEqual(
          expect.arrayContaining(unlinkedOnly)
        );

        const merged = yield* merge(GITHUB, SLACK);
        const person = merged.body.into;
        expect(merged.body).toEqual({ from: GITHUB, into: person, moved: 1 });
        expect(person).toStartWith("per_");
        expect(yield* directory()).toEqual([
          { personId: person, actors: [GITHUB, SLACK] },
        ]);
        expect((yield* merge(GITHUB, SLACK)).body.moved).toBe(0);

        const unlinked = yield* call(
          send,
          "people.unlink",
          { actor: GITHUB, personId: person },
          session
        );
        expect(unlinked.status).toBe(200);
        expect(yield* directory()).toEqual(
          expect.arrayContaining([
            { personId: person, actors: [SLACK] },
            { personId: undefined, actors: [GITHUB] },
          ])
        );
      })
  );
});
