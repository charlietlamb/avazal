import { expect } from "bun:test";
import { Auth } from "@avazal/auth";
import { MembershipLive } from "@avazal/auth/membership";
import { Database } from "@avazal/db/client";
import { member, user } from "@avazal/db/schema";
import { Member, MemberId, OrganizationId } from "@avazal/schema/principal";
import { browserSession, type Session } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { seedOrganization } from "@avazal/testing/fixtures";
import { HttpServerRequest } from "@effect/platform";
import { and, eq } from "drizzle-orm";
import { Effect, Option } from "effect";
import { sessionCheck } from "../src/http/hint-stream";
import { ApiHarness, apiClient } from "./api-client";
import { signUpAndOpen } from "./worker-harness";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";

const ownerOf = (email: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const session = browserSession(
      (request) => auth.handler(request),
      API_ORIGIN,
      WEB_URL
    );
    const opened = yield* signUpAndOpen(session, email);
    if (Option.isNone(opened)) {
      return yield* Effect.die("no workspace opened");
    }
    return { session, home: opened.value };
  });

const joinSecondOrganization = (session: Session, home: Member, slug: string) =>
  Effect.gen(function* () {
    const auth = yield* Auth;
    const other = yield* seedOrganization(slug);
    yield* Effect.promise(() =>
      auth.api.addMember({
        body: {
          userId: home.userId,
          organizationId: other.organizationId,
          role: "member",
        },
      })
    );
    yield* Effect.promise(() =>
      session.post("/api/auth/organization/set-active", {
        organizationId: other.organizationId,
      })
    );
    return other.organizationId;
  });

const setActive = (session: Session, organizationId: string) =>
  Effect.promise(() =>
    session.post("/api/auth/organization/set-active", { organizationId })
  );

const streamStillValid = (session: Session, streaming: Member) =>
  Effect.flatten(sessionCheck(streaming)).pipe(
    Effect.provideService(
      HttpServerRequest.HttpServerRequest,
      HttpServerRequest.fromWeb(
        new Request(`${API_ORIGIN}/v1/mail/events`, {
          headers: { cookie: session.jar.header() },
        })
      )
    ),
    Effect.provide(MembershipLive)
  );

it.live(ApiHarness, 60_000)("access leaks", (it) => {
  it.effect("only admins and owners read billing", () =>
    Effect.gen(function* () {
      const { session } = yield* ownerOf("owner@billing-leak.test");
      const asOwner = yield* (yield* apiClient(session))("/v1/billing");
      const { session: other, home } = yield* ownerOf("mo@billing-leak.test");
      yield* joinSecondOrganization(other, home, "billing-leak-b");
      const asMember = yield* (yield* apiClient(other))("/v1/billing");

      expect({ owner: asOwner.status, member: asMember.status }).toEqual({
        owner: 503,
        member: 403,
      });
    }).pipe(Effect.scoped)
  );

  it.effect("plain members can't change a sending domain", () =>
    Effect.gen(function* () {
      const { session } = yield* ownerOf("owner@domain-leak.test");
      const asOwner = yield* (yield* apiClient(session))(
        "/v1/mail/sending-health/domain-leak.test/warm-up",
        { method: "POST", body: JSON.stringify({ enabled: true }) }
      );
      const { session: other, home } = yield* ownerOf("mo@domain-leak.test");
      yield* joinSecondOrganization(other, home, "domain-leak-b");
      const call = yield* apiClient(other);
      const warmUp = yield* call(
        "/v1/mail/sending-health/domain-leak.test/warm-up",
        { method: "POST", body: JSON.stringify({ enabled: true }) }
      );
      const postmaster = yield* call(
        "/v1/mail/sending-health/domain-leak.test/postmaster",
        { method: "POST" }
      );

      expect({
        owner: asOwner.status,
        warmUp: warmUp.status,
        postmaster: postmaster.status,
      }).toEqual({ owner: 404, warmUp: 403, postmaster: 403 });
    }).pipe(Effect.scoped)
  );

  it.effect("settings saved in one organization stay out of another", () =>
    Effect.gen(function* () {
      const { session, home } = yield* ownerOf("two@settings-leak.test");
      const call = yield* apiClient(session);
      yield* call("/v1/mail/settings/ai", {
        method: "PUT",
        body: JSON.stringify({ draftsEnabled: true, instructions: "home" }),
      });
      yield* call("/v1/chat/preferences", {
        method: "PUT",
        body: JSON.stringify({ keywords: ["home"] }),
      });
      yield* joinSecondOrganization(session, home, "settings-leak-b");

      const ai = yield* call("/v1/mail/settings/ai");
      const chat = yield* call("/v1/chat/preferences");
      yield* call("/v1/chat/preferences", {
        method: "PUT",
        body: JSON.stringify({ keywords: ["away"] }),
      });
      yield* setActive(session, home.organizationId);
      const back = yield* call("/v1/chat/preferences");

      expect({
        ai: [ai.status, ai.body],
        chat: [chat.status, chat.body?.keywords],
        back: back.body?.keywords,
      }).toEqual({
        ai: [200, { draftsEnabled: false, instructions: "" }],
        chat: [200, []],
        back: ["home"],
      });
    }).pipe(Effect.scoped)
  );

  it.effect(
    "an event stream ends once its member is removed or switches away",
    () =>
      Effect.gen(function* () {
        const db = yield* Database;
        const { session, home } = yield* ownerOf("sse@stream-leak.test");
        const away = yield* joinSecondOrganization(
          session,
          home,
          "stream-leak-b"
        );
        const [awayMember] = yield* Effect.promise(() =>
          db
            .select({ id: member.id })
            .from(member)
            .where(
              and(
                eq(member.userId, home.userId),
                eq(member.organizationId, away)
              )
            )
        );
        const streaming = Member.make({
          userId: home.userId,
          organizationId: OrganizationId.make(away),
          memberId: MemberId.make(awayMember?.id ?? "missing"),
          role: "member",
        });

        const whileMember = yield* streamStillValid(session, streaming);
        yield* setActive(session, home.organizationId);
        const afterSwitch = yield* streamStillValid(session, streaming);
        yield* setActive(session, away);
        yield* Effect.promise(() =>
          db
            .delete(member)
            .where(
              and(
                eq(member.userId, home.userId),
                eq(member.organizationId, away)
              )
            )
        );
        const afterRemoval = yield* streamStillValid(session, streaming);
        const [stillUser] = yield* Effect.promise(() =>
          db.select({ id: user.id }).from(user).where(eq(user.id, home.userId))
        );

        expect({
          whileMember,
          afterSwitch,
          afterRemoval,
          user: stillUser?.id,
        }).toEqual({
          whileMember: true,
          afterSwitch: false,
          afterRemoval: false,
          user: home.userId,
        });
      }).pipe(Effect.scoped)
  );
});
