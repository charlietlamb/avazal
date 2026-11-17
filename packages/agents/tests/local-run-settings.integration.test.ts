import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import { member, memberSettings } from "@avazal/db/schema";
import { LocalRunMembersInvalid } from "@avazal/schema/agents/local-run-settings-api";
import { it } from "@avazal/testing/effect-test";
import { seedMember, seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { eq, inArray } from "drizzle-orm";
import { Effect, Layer } from "effect";
import {
  LocalRunSettingsRepository,
  LocalRunSettingsRepositoryLive,
} from "../src/repositories/local-run-settings";

const TestLive = LocalRunSettingsRepositoryLive.pipe(
  Layer.provideMerge(TestDatabase)
);

it.live(TestLive)("local run settings", (it) => {
  it.effect(
    "defaults missing rows and isolates members and organizations",
    () =>
      Effect.gen(function* () {
        const owner = yield* seedOrganization("local-runs-owner");
        const teammate = yield* seedMember(
          owner.organizationId,
          "local-runs-teammate"
        );
        const other = yield* seedOrganization("local-runs-other");
        const settings = yield* LocalRunSettingsRepository;
        expect(yield* settings.get(owner)).toEqual({
          access: "everyone",
          members: [],
        });
        yield* settings.put(owner, { access: "only_me", members: [] });
        expect(yield* settings.get(owner)).toEqual({
          access: "only_me",
          members: [],
        });
        expect(yield* settings.get(teammate)).toEqual({
          access: "everyone",
          members: [],
        });
        expect(yield* settings.get(other)).toEqual({
          access: "everyone",
          members: [],
        });
        const chosen = {
          access: "chosen" as const,
          members: [teammate.userId],
        };
        expect(
          yield* settings.put(owner, {
            access: "chosen",
            members: [owner.userId, teammate.userId, teammate.userId],
          })
        ).toEqual(chosen);
        expect(yield* settings.get(owner)).toEqual(chosen);
        for (const id of ["unknown", other.userId]) {
          const error = yield* Effect.flip(
            settings.put(owner, { access: "chosen", members: [id] })
          );
          expect(error).toBeInstanceOf(LocalRunMembersInvalid);
          expect(yield* settings.get(owner)).toEqual(chosen);
        }
        yield* settings.put(owner, { access: "everyone", members: [] });
        expect(yield* settings.get(owner)).toEqual({
          access: "everyone",
          members: [],
        });
        const db = yield* Database;
        const rows = yield* Effect.promise(() =>
          db.select().from(memberSettings)
        );
        expect(rows).toHaveLength(1);
        expect(rows[0]?.aiDraftsEnabled).toBe(false);
      })
  );

  it.effect("preserves other member preferences on update", () =>
    Effect.gen(function* () {
      const owner = yield* seedOrganization("local-runs-existing");
      const db = yield* Database;
      yield* Effect.promise(() =>
        db.insert(memberSettings).values({
          organizationId: owner.organizationId,
          userId: owner.userId,
          aiDraftsEnabled: true,
          createdAt: new Date(0),
          updatedAt: new Date(0),
        })
      );
      const settings = yield* LocalRunSettingsRepository;
      yield* settings.put(owner, { access: "only_me", members: [] });
      const [row] = yield* Effect.promise(() =>
        db
          .select()
          .from(memberSettings)
          .where(eq(memberSettings.userId, owner.userId))
      );
      expect(row?.aiDraftsEnabled).toBe(true);
      expect(row?.localRunAccess).toBe("only_me");
    })
  );

  it.effect("drops previously chosen members who left the organization", () =>
    Effect.gen(function* () {
      const owner = yield* seedOrganization("local-runs-departed");
      const first = yield* seedMember(
        owner.organizationId,
        "local-runs-departed-first"
      );
      const second = yield* seedMember(
        owner.organizationId,
        "local-runs-departed-second"
      );
      const members = [first.userId, second.userId];
      const settings = yield* LocalRunSettingsRepository;
      yield* settings.put(owner, { access: "chosen", members });
      const db = yield* Database;
      yield* Effect.promise(() =>
        db
          .delete(member)
          .where(inArray(member.id, [first.memberId, second.memberId]))
      );
      expect(yield* settings.get(owner)).toEqual({
        access: "chosen",
        members: [],
      });
      expect(
        yield* settings.put(owner, { access: "only_me", members })
      ).toEqual({ access: "only_me", members: [] });
      const [row] = yield* Effect.promise(() =>
        db
          .select()
          .from(memberSettings)
          .where(eq(memberSettings.userId, owner.userId))
      );
      expect(row?.localRunMembers).toEqual([]);
      expect(row?.localRunAccess).toBe("only_me");
      expect(
        yield* Effect.flip(
          settings.put(owner, { access: "chosen", members: [first.userId] })
        )
      ).toBeInstanceOf(LocalRunMembersInvalid);
    })
  );
});
