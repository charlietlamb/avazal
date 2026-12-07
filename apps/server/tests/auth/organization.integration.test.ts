import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { Database } from "@avazal/db/client";
import {
  invitation,
  member,
  organization,
  session as sessionTable,
  user,
} from "@avazal/db/schema";
import { workspaceSlug } from "@avazal/schema/workspace-slug";
import { it } from "@avazal/testing/effect-test";
import { asc, eq, inArray } from "drizzle-orm";
import { Deferred, Effect, Fiber, Option } from "effect";
import { type ApiCall, ApiHarness, apiClient } from "../api-client";
import {
  authSession,
  BRANDED_DOMAIN,
  openWorkspace,
  signUpAndOpen,
  TEST_BRAND,
} from "../worker/worker-harness";

const unverifiedSignUp = (email: string) =>
  Effect.gen(function* () {
    const session = yield* authSession;
    yield* signUpAndOpen(session, email);
    return session;
  });

const signedUp = (email: string) =>
  Effect.tap(unverifiedSignUp(email), () =>
    Effect.flatMap(Database, (db) =>
      Effect.promise(() =>
        db
          .update(user)
          .set({ emailVerified: true })
          .where(eq(user.email, email))
      )
    )
  );

const verifiedSignIn = (email: string, emailVerified: boolean) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const context = yield* Effect.promise(() => auth.$context);
    const created = yield* Effect.promise(async () => {
      const signedIn = await context.internalAdapter.createUser({
        email,
        name: email.split("@")[0] ?? email,
        emailVerified,
      });
      await context.internalAdapter.createSession(signedIn.id);
      return signedIn;
    });
    const opened = yield* openWorkspace(email);
    return {
      userId: created.id,
      activeOrganizationId: Option.match(opened, {
        onNone: (): string | undefined => undefined,
        onSome: (found): string | undefined => found.organizationId,
      }),
    };
  });

const memberships = (email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(() =>
      db
        .select({
          organizationId: member.organizationId,
          role: member.role,
          autoJoinDomain: organization.autoJoinDomain,
          name: organization.name,
        })
        .from(member)
        .innerJoin(user, eq(user.id, member.userId))
        .innerJoin(organization, eq(organization.id, member.organizationId))
        .where(eq(user.email, email))
        .orderBy(asc(member.createdAt))
    )
  );

const autoJoin = (call: ApiCall, enabled: boolean) =>
  call("/v1/org/settings/auto-join", {
    method: "PUT",
    body: JSON.stringify({ enabled }),
  });

const settings = (call: ApiCall) => call("/v1/org/settings");

const refetchBrand = (call: ApiCall) =>
  call("/v1/org/brand/refresh", { method: "POST" });

it.live(ApiHarness, 60_000)("organizations", (it) => {
  it.effect("gives every new user exactly one workspace they own", () =>
    Effect.gen(function* () {
      yield* signedUp("first@solo.test");
      const rows = yield* memberships("first@solo.test");
      expect(rows.map(({ role, name }) => ({ role, name }))).toEqual([
        { role: "owner", name: "Solo" },
      ]);
      const pat = yield* verifiedSignIn("pat@gmail.com", true);
      expect(pat.activeOrganizationId).toBeTruthy();
      expect(
        (yield* memberships("pat@gmail.com")).map(({ role, name }) => ({
          role,
          name,
        }))
      ).toEqual([{ role: "owner", name: "pat's workspace" }]);
    })
  );

  it.effect("lets a member create another workspace and makes it active", () =>
    Effect.gen(function* () {
      const founder = yield* signedUp("founder@second.test");
      const [home] = yield* memberships("founder@second.test");
      const created = yield* Effect.promise(() =>
        founder.post("/api/auth/organization/create", {
          name: "Side Project",
          slug: workspaceSlug("Side Project"),
        })
      );
      expect(created.status).toBe(200);
      const rows = yield* memberships("founder@second.test");
      expect(rows.map(({ name, role }) => ({ name, role }))).toEqual([
        { name: home?.name ?? "", role: "owner" },
        { name: "Side Project", role: "owner" },
      ]);
      const [active] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .select({ id: sessionTable.activeOrganizationId })
            .from(sessionTable)
            .innerJoin(user, eq(user.id, sessionTable.userId))
            .where(eq(user.email, "founder@second.test"))
        )
      );
      expect(active?.id).toBe(rows[1]?.organizationId);

      const back = yield* Effect.promise(() =>
        founder.post("/api/auth/organization/set-active", {
          organizationId: home?.organizationId,
        })
      );
      expect(back.status).toBe(200);
    }).pipe(Effect.scoped)
  );

  it.effect("refuses workspace creation to a user without a workspace", () =>
    Effect.gen(function* () {
      const guest = yield* signedUp("guest@second.test");
      yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .delete(member)
            .where(
              inArray(
                member.userId,
                db
                  .select({ id: user.id })
                  .from(user)
                  .where(eq(user.email, "guest@second.test"))
              )
            )
        )
      );
      const refused = yield* Effect.promise(() =>
        guest.post("/api/auth/organization/create", {
          name: "Sneaky",
          slug: workspaceSlug("Sneaky"),
        })
      );
      expect(refused.status).toBe(403);
      expect(yield* memberships("guest@second.test")).toEqual([]);
    }).pipe(Effect.scoped)
  );

  it.effect(
    "auto-joins verified work-domain signups only while the owner keeps it on",
    () =>
      Effect.gen(function* () {
        const owner = yield* signedUp("owner@northwind.test");
        const [home] = yield* memberships("owner@northwind.test");
        expect(home?.role).toBe("owner");

        const before = yield* settings(yield* apiClient(owner));
        expect(before).toEqual({
          status: 200,
          body: {
            role: "owner",
            autoJoinDomain: null,
            eligibleDomain: "northwind.test",
          },
        });

        const enabled = yield* autoJoin(yield* apiClient(owner), true);
        expect(enabled.status).toBe(200);
        expect(enabled.body.autoJoinDomain).toBe("northwind.test");

        const ana = yield* verifiedSignIn("ana@northwind.test", true);
        expect(ana.activeOrganizationId).toBe(home?.organizationId);
        expect(
          (yield* memberships("ana@northwind.test")).map(
            ({ organizationId, role }) => ({ organizationId, role })
          )
        ).toEqual([
          { organizationId: home?.organizationId ?? "", role: "member" },
        ]);

        const auth = yield* Auth;
        const context = yield* Effect.promise(() => auth.$context);
        yield* Effect.promise(() =>
          context.internalAdapter.createSession(ana.userId)
        );
        expect(yield* memberships("ana@northwind.test")).toHaveLength(1);

        yield* verifiedSignIn("ben@northwind.test", false);
        const ben = yield* memberships("ben@northwind.test");
        expect(ben).toHaveLength(1);
        expect(ben[0]?.organizationId).not.toBe(home?.organizationId);
        expect(ben[0]?.role).toBe("owner");

        const rival = yield* signedUp("eve@northwind.test");
        const taken = yield* autoJoin(yield* apiClient(rival), true);
        expect(taken.status).toBe(409);
        expect(taken.body._tag).toBe("DomainTaken");

        const disabled = yield* autoJoin(yield* apiClient(owner), false);
        expect(disabled.body.autoJoinDomain).toBeNull();
        yield* verifiedSignIn("dan@northwind.test", true);
        const dan = yield* memberships("dan@northwind.test");
        expect(dan[0]?.organizationId).not.toBe(home?.organizationId);
      }).pipe(Effect.scoped)
  );

  it.effect("a claim that loses a race for the domain is DomainTaken", () =>
    Effect.gen(function* () {
      const db = yield* Database;
      const claimant = yield* signedUp("kim@contoso.test");
      yield* signedUp("lee@contoso.test");
      const [rival] = yield* memberships("lee@contoso.test");
      const held = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const holder = yield* Effect.fork(
        Effect.promise(() =>
          db.transaction(async (tx) => {
            await tx
              .update(organization)
              .set({ autoJoinDomain: "contoso.test" })
              .where(eq(organization.id, rival?.organizationId ?? ""));
            await Effect.runPromise(Deferred.succeed(held, undefined));
            await Effect.runPromise(Deferred.await(release));
          })
        )
      );
      yield* Deferred.await(held);
      const claim = yield* Effect.fork(
        autoJoin(yield* apiClient(claimant), true)
      );
      yield* Effect.sleep("500 millis");
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(holder);
      const lost = yield* Fiber.join(claim);
      expect(lost.status).toBe(409);
      expect(lost.body._tag).toBe("DomainTaken");
    }).pipe(Effect.scoped)
  );

  it.effect("an unverified email cannot claim its company domain", () =>
    Effect.gen(function* () {
      const squatter = yield* unverifiedSignUp("ceo@fabrikam.test");
      expect(
        (yield* settings(yield* apiClient(squatter))).body.eligibleDomain
      ).toBeNull();
      const refused = yield* autoJoin(yield* apiClient(squatter), true);
      expect(refused.status).toBe(409);
      expect(refused.body._tag).toBe("DomainIneligible");
      const [home] = yield* memberships("ceo@fabrikam.test");
      expect(home?.autoJoinDomain).toBeNull();
    }).pipe(Effect.scoped)
  );

  it.effect("refuses to open a free email provider to everyone", () =>
    Effect.gen(function* () {
      const zoe = yield* signedUp("zoe@gmail.com");
      const refused = yield* autoJoin(yield* apiClient(zoe), true);
      expect(refused.status).toBe(409);
      expect(refused.body._tag).toBe("DomainIneligible");
      expect(
        (yield* settings(yield* apiClient(zoe))).body.eligibleDomain
      ).toBeNull();
      const unbranded = yield* refetchBrand(yield* apiClient(zoe));
      expect(unbranded.status).toBe(409);
      expect(unbranded.body._tag).toBe("DomainIneligible");
    }).pipe(Effect.scoped)
  );

  it.effect("refetches the logo from the workspace's company domain", () =>
    Effect.gen(function* () {
      const owner = yield* signedUp(`owner@${BRANDED_DOMAIN}`);
      const [home] = yield* memberships(`owner@${BRANDED_DOMAIN}`);
      yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .update(organization)
            .set({ name: "Renamed", logo: null, metadata: null })
            .where(eq(organization.id, home?.organizationId ?? ""))
        )
      );

      const refetched = yield* refetchBrand(yield* apiClient(owner));
      expect(refetched).toEqual({
        status: 200,
        body: { logo: TEST_BRAND.logo },
      });
      const [saved] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .select({
              name: organization.name,
              logo: organization.logo,
              metadata: organization.metadata,
            })
            .from(organization)
            .where(eq(organization.id, home?.organizationId ?? ""))
        )
      );
      expect(saved).toEqual({
        name: "Renamed",
        logo: TEST_BRAND.logo,
        metadata: JSON.stringify({ darkLogo: null, monochrome: "dark" }),
      });

      const plain = yield* signedUp("owner@plain-brand.test");
      const missing = yield* refetchBrand(yield* apiClient(plain));
      expect(missing.status).toBe(404);
      expect(missing.body._tag).toBe("BrandNotFound");
    }).pipe(Effect.scoped)
  );

  it.effect("lets owners invite and keeps members away from org controls", () =>
    Effect.gen(function* () {
      const owner = yield* signedUp("lead@acme-roles.test");
      const [home] = yield* memberships("lead@acme-roles.test");
      const organizationId = home?.organizationId ?? "";

      const invited = yield* Effect.promise(() =>
        owner.post("/api/auth/organization/invite-member", {
          email: "new@elsewhere.test",
          role: "member",
          organizationId,
        })
      );
      expect(invited.status).toBe(200);
      const pending = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .select({ email: invitation.email, status: invitation.status })
            .from(invitation)
            .where(eq(invitation.organizationId, organizationId))
        )
      );
      expect(pending).toEqual([
        { email: "new@elsewhere.test", status: "pending" },
      ]);

      const helper = yield* signedUp("helper@acme-roles.test");
      const auth = yield* Auth;
      const [helperUser] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .select({ id: user.id })
            .from(user)
            .where(eq(user.email, "helper@acme-roles.test"))
        )
      );
      yield* Effect.promise(() =>
        auth.api.addMember({
          body: {
            userId: helperUser?.id ?? "",
            organizationId,
            role: "member",
          },
        })
      );
      const switched = yield* Effect.promise(() =>
        helper.post("/api/auth/organization/set-active", { organizationId })
      );
      expect(switched.status).toBe(200);

      expect((yield* settings(yield* apiClient(helper))).body.role).toBe(
        "member"
      );
      expect((yield* autoJoin(yield* apiClient(helper), true)).status).toBe(
        403
      );
      expect((yield* refetchBrand(yield* apiClient(helper))).status).toBe(403);
      const memberInvite = yield* Effect.promise(() =>
        helper.post("/api/auth/organization/invite-member", {
          email: "sneaky@elsewhere.test",
          role: "admin",
          organizationId,
        })
      );
      expect(memberInvite.status).toBe(403);

      const context = yield* Effect.promise(() => auth.$context);
      const next = yield* Effect.promise(() =>
        context.internalAdapter.createSession(helperUser?.id ?? "")
      );
      const [resumed] = yield* Effect.flatMap(Database, (db) =>
        Effect.promise(() =>
          db
            .select({ activeOrganizationId: sessionTable.activeOrganizationId })
            .from(sessionTable)
            .where(eq(sessionTable.id, next.id))
        )
      );
      expect(resumed?.activeOrganizationId).toBe(organizationId);
    }).pipe(Effect.scoped)
  );
});
