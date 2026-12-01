import { describe, expect, test } from "bun:test";
import { OutcomeUnknown } from "@avazal/chat/domain/errors";
import { ExternalId } from "@avazal/schema/chat/ids";
import { UsergroupCommand } from "@avazal/schema/chat/usergroups";
import { Effect, Schema } from "effect";
import { type AdminDeps, makeAdmin } from "../src/provider/writes/slack-admin";
import { makeUsergroupWrites } from "../src/provider/writes/slack-usergroups";
import type { Params } from "../src/transport/wire";

const id = ExternalId.make("S123");
const alice = ExternalId.make("U123");
const bob = ExternalId.make("U456");
const fixture = (members: readonly string[], fail = false) => {
  const calls: { method: string; params: Params }[] = [];
  const deps: Pick<AdminDeps, "read" | "write"> = {
    read: (_method, _params, schema) =>
      Schema.decodeUnknown(schema)({
        usergroups: [{ id, users: members }],
      }).pipe(
        Effect.orDie,
        Effect.map((result) => ({ result, self: alice }))
      ),
    write: (method, params, schema) =>
      Effect.gen(function* () {
        calls.push({ method, params });
        if (fail) {
          return yield* new OutcomeUnknown({ reason: "response lost" });
        }
        const result = yield* Schema.decodeUnknown(schema)({
          usergroup: { id },
        }).pipe(Effect.orDie);
        return { result, self: alice };
      }),
  };
  return { calls, write: makeUsergroupWrites(deps) };
};

describe("user group writes", () => {
  test("creates a group with the requested metadata", async () => {
    const run = fixture([]);
    expect(
      await Effect.runPromise(
        run.write({
          _tag: "Create",
          name: "Reviewers",
          handle: "reviewers",
          description: "Release reviewers",
        })
      )
    ).toEqual({ id });
    expect(run.calls).toEqual([
      {
        method: "usergroups.create",
        params: {
          name: "Reviewers",
          handle: "reviewers",
          description: "Release reviewers",
        },
      },
    ]);
  });
  test("rejects stale membership without writing", async () => {
    const run = fixture([alice, bob]);
    const failure = await Effect.runPromise(
      run
        .write({
          _tag: "SetMembers",
          id,
          expectedMemberIds: [alice],
          memberIds: [alice],
        })
        .pipe(Effect.flip)
    );
    expect(failure._tag).toBe("Rejected");
    expect(run.calls).toEqual([]);
  });
  test("compares membership as sets and removes duplicate IDs", async () => {
    const run = fixture([bob, alice]);
    await Effect.runPromise(
      run.write({
        _tag: "SetMembers",
        id,
        expectedMemberIds: [alice, bob],
        memberIds: [alice, alice],
      })
    );
    expect(run.calls).toEqual([
      {
        method: "usergroups.users.update",
        params: { usergroup: id, users: alice },
      },
    ]);
  });
  test("preserves unknown delivery without replay", async () => {
    const run = fixture([], true);
    const failure = await Effect.runPromise(
      run.write({ _tag: "Disable", id }).pipe(Effect.flip)
    );
    expect(failure._tag).toBe("OutcomeUnknown");
    expect(run.calls).toHaveLength(1);
  });
  test("requires an explicit disable rather than empty membership", () => {
    expect(
      Schema.is(UsergroupCommand)({
        _tag: "SetMembers",
        id,
        expectedMemberIds: [],
        memberIds: [],
      })
    ).toBe(false);
    expect(
      Schema.is(UsergroupCommand)({
        _tag: "Create",
        name: "",
        handle: "invalid handle",
        description: "",
      })
    ).toBe(false);
  });
});

test("directory listing requests and preserves deactivated groups", async () => {
  const calls: Params[] = [];
  const read: AdminDeps["read"] = (_method, params, schema) => {
    calls.push(params);
    return Schema.decodeUnknown(schema)({
      usergroups: [
        {
          id: "Sdisabled",
          handle: "archived",
          name: "Archived",
          users: [],
          date_delete: 123,
        },
      ],
    }).pipe(
      Effect.orDie,
      Effect.map((result) => ({ result, self: alice }))
    );
  };
  const admin = makeAdmin({
    lookup: read,
    read,
    write: read,
    self: Effect.succeed(alice),
    now: Effect.succeed(new Date(0)),
    conversationInfo: () => Effect.dieMessage("Unexpected conversation read"),
    writeVoid: () => Effect.dieMessage("Unexpected write"),
  });
  const page = await Effect.runPromise(admin.listUsergroups());
  expect(calls).toEqual([{ include_users: true, include_disabled: true }]);
  expect(page.changes).toEqual([
    {
      _tag: "UsergroupsSet",
      usergroups: [
        {
          externalId: ExternalId.make("Sdisabled"),
          name: "Archived",
          handle: "archived",
          description: null,
          memberIds: [],
          disabled: true,
        },
      ],
    },
  ]);
});
