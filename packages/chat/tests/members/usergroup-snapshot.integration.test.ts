import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { chatUsergroup } from "@avazal/db/schema";
import { it } from "@avazal/testing/effect-test";
import { Effect } from "effect";
import { ChatTestLive, setUpWorkspace, x } from "../chat-fixtures";

it.effect(
  "complete snapshots retain disabled groups; legacy active-only snapshots remove them",
  () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const { apply } = yield* setUpWorkspace("usergroup-snapshot");
      const active = {
        externalId: x("SACTIVE"),
        handle: "active",
        name: "Active",
        description: null,
        memberIds: [],
        disabled: false,
      };
      const disabled = {
        ...active,
        externalId: x("SDISABLED"),
        disabled: true,
      };
      const snapshot = {
        _tag: "UsergroupsSet",
        usergroups: [active, disabled],
      } as const;
      const rows = () =>
        Effect.promise(() =>
          db
            .select({
              id: chatUsergroup.externalId,
              disabled: chatUsergroup.disabled,
            })
            .from(chatUsergroup)
            .orderBy(chatUsergroup.externalId)
        );
      yield* apply([snapshot]);
      expect(yield* rows()).toEqual([
        { id: "SACTIVE", disabled: false },
        { id: "SDISABLED", disabled: true },
      ]);
      yield* apply([snapshot]);
      expect((yield* rows()).length).toBe(2);
      yield* apply([{ _tag: "UsergroupsSet", usergroups: [active] }]);
      expect(yield* rows()).toEqual([{ id: "SACTIVE", disabled: false }]);
      yield* apply([snapshot]);
      expect((yield* rows()).length).toBe(2);
    }).pipe(Effect.provide(ChatTestLive))
);
