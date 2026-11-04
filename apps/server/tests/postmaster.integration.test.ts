import { expect } from "bun:test";
import { Database } from "@avazal/db/client";
import {
  account,
  mailAccount,
  mailSendingDomain,
  user,
} from "@avazal/db/schema";
import { Postmaster } from "@avazal/deliverability/postmaster";
import { statsDates } from "@avazal/deliverability/postmaster-records";
import { GmailFake } from "@avazal/gmail-fake";
import { toMailAccountId } from "@avazal/mail/account";
import { scopesFor } from "@avazal/schema/deliverability";
import { browserSession, type Session } from "@avazal/testing/auth-session";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { and, eq } from "drizzle-orm";
import { Clock, Effect } from "effect";
import { makeFetch } from "../src/app";
import { ApiHarness, apiClient } from "./api-client";
import { accountState, signUpAndOpen } from "./worker-harness";

const API_ORIGIN = "http://127.0.0.1:3003";
const WEB_URL = "http://localhost:3005";
const GMAIL_MODIFY = "https://www.googleapis.com/auth/gmail.modify";
const PM_DOMAIN = "https://www.googleapis.com/auth/postmaster.domain";
const PM_TRAFFIC =
  "https://www.googleapis.com/auth/postmaster.traffic.readonly";
const RESULT = `${WEB_URL}/settings/sending-health`;

const consentFlow = (session: Session, scopes?: readonly string[]) =>
  Effect.promise(async () => {
    const started = await session.post("/api/auth/oauth2/link", {
      providerId: "gmail",
      callbackURL: RESULT,
      errorCallbackURL: RESULT,
      ...(scopes ? { scopes } : {}),
    });
    const { url } = (await started.json()) as { url: string };
    const consent = await fetch(url, { redirect: "manual" });
    const callback = new URL(consent.headers.get("location") ?? "");
    const landed = await session.get(`${callback.pathname}${callback.search}`);
    return {
      authorization: new URL(url),
      location: landed.headers.get("location"),
    };
  });

const rowsOf = (email: string) =>
  Effect.flatMap(Database, (db) =>
    Effect.promise(async () => ({
      accounts: await db
        .select({ id: account.id, scope: account.scope })
        .from(account)
        .innerJoin(user, eq(user.id, account.userId))
        .where(and(eq(user.email, email), eq(account.providerId, "gmail"))),
      mailboxes: await db
        .select({
          id: mailAccount.id,
          scope: mailAccount.scope,
          permissionRequestedAt: mailAccount.permissionRequestedAt,
          status: mailAccount.status,
        })
        .from(mailAccount)
        .innerJoin(user, eq(user.id, mailAccount.userId))
        .where(eq(user.email, email)),
    }))
  );

const domainOf = (body: {
  readonly items: readonly Record<string, unknown>[];
}) => body.items.find((item) => item.id === "postmaster");

it.live(ApiHarness, 120_000)("postmaster and permissions", (it) => {
  it.effect(
    "connects with mail scopes only, upgrades the same row, sets Postmaster up, and refuses another Google account",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const db = yield* Database;
        const appFetch = yield* makeFetch;
        const session = browserSession(appFetch, API_ORIGIN, WEB_URL);
        const email = "postmaster@acme.test";
        yield* signUpAndOpen(session, email);

        const connect = yield* consentFlow(session);
        const connected = yield* rowsOf(email);
        const accountId = connected.mailboxes[0]?.id ?? "";
        yield* eventually(
          accountState(toMailAccountId(accountId)),
          (state) => state?.status === "Live"
        );

        expect(connect.authorization.searchParams.get("scope")).toBe(
          `openid email profile ${GMAIL_MODIFY}`
        );
        expect(
          connect.authorization.searchParams.get("include_granted_scopes")
        ).toBe("true");
        expect(connect.location).toBe(RESULT);
        expect(connected.accounts).toEqual([
          {
            id: connected.accounts[0]?.id ?? "",
            scope: `openid,email,profile,${GMAIL_MODIFY}`,
          },
        ]);
        expect(
          connected.mailboxes.map(({ id, scope, permissionRequestedAt }) => ({
            id,
            scope,
            permissionRequestedAt,
          }))
        ).toEqual([
          {
            id: accountId,
            scope: `openid,email,profile,${GMAIL_MODIFY}`,
            permissionRequestedAt: null,
          },
        ]);

        const call = yield* apiClient(session);
        const [before] = (yield* call("/v1/mail/sending-health")).body;
        const refused = yield* call(
          "/v1/mail/sending-health/example.com/postmaster",
          { method: "POST" }
        );

        expect(before.postmaster).toEqual({
          _tag: "NeedsPermission",
          accountId,
        });
        expect(domainOf(before)).toMatchObject({ state: "not_applicable" });
        expect(refused).toEqual({
          status: 403,
          body: {
            _tag: "PermissionRequired",
            capability: "postmaster",
            message: "Avazal needs another Google permission",
          },
        });

        const full = scopesFor(["mail", "postmaster"]);
        const askPermission = () =>
          call("/v1/mail/sending-health/permissions", {
            method: "POST",
            body: JSON.stringify({ accountId, capability: "postmaster" }),
          });

        expect((yield* askPermission()).status).toBe(204);
        yield* fake.denyScopes([PM_TRAFFIC]);
        const partial = yield* consentFlow(session, full);
        const afterPartial = yield* rowsOf(email);
        const [partialHealth] = (yield* call("/v1/mail/sending-health")).body;

        expect(partial.location).toBe(RESULT);
        expect(afterPartial.accounts.map(({ id }) => id)).toEqual(
          connected.accounts.map(({ id }) => id)
        );
        expect(afterPartial.mailboxes).toEqual([
          {
            id: accountId,
            scope: `openid,email,profile,${GMAIL_MODIFY},${PM_DOMAIN}`,
            permissionRequestedAt: null,
            status: "Live",
          },
        ]);
        expect(partialHealth.postmaster).toEqual({
          _tag: "NeedsPermission",
          accountId,
        });
        expect(
          (yield* call("/v1/mail/sending-health/example.com/postmaster", {
            method: "POST",
          })).status
        ).toBe(403);

        expect((yield* askPermission()).status).toBe(204);
        const granted = yield* consentFlow(session, full);
        const afterGrant = yield* rowsOf(email);

        expect(granted.location).toBe(RESULT);
        expect(afterGrant.accounts.map(({ id }) => id)).toEqual(
          connected.accounts.map(({ id }) => id)
        );
        expect(afterGrant.mailboxes[0]?.scope).toBe(
          `openid,email,profile,${GMAIL_MODIFY},${PM_DOMAIN},${PM_TRAFFIC}`
        );
        expect(yield* fake.scopeRequests()).toEqual([
          ["openid", "email", "profile", GMAIL_MODIFY],
          ["openid", "email", "profile", GMAIL_MODIFY, PM_DOMAIN, PM_TRAFFIC],
          ["openid", "email", "profile", GMAIL_MODIFY, PM_DOMAIN, PM_TRAFFIC],
        ]);

        const requestsBefore = (yield* fake.requests()).length;
        const verifying = yield* call(
          "/v1/mail/sending-health/example.com/postmaster",
          { method: "POST" }
        );
        const setupCalls = (yield* fake.requests())
          .slice(requestsBefore)
          .filter((request) => request.path.startsWith("/v2/"))
          .map(({ method, path, query }) => `${method} ${path}${query}`);

        expect(verifying.status).toBe(200);
        expect(verifying.body.postmaster).toEqual({
          _tag: "Verifying",
          accountId,
          record: {
            type: "TXT",
            host: "example.com",
            value: "google-site-verification=fake-example.com",
          },
        });
        expect(setupCalls).toEqual([
          "GET /v2/domains/example.com",
          "POST /v2/domains",
          "GET /v2/domains/example.com/verificationToken?verificationMethod=TXT",
          "POST /v2/domains/example.com:verify",
        ]);
        expect(yield* fake.postmaster.registered()).toEqual({
          "example.com": { verified: false },
        });

        const now = new Date(yield* Clock.currentTimeMillis);
        const [first, second] = statsDates(now).slice(-2);
        yield* fake.postmaster.publishTxt("example.com");
        yield* fake.postmaster.setStats("example.com", [
          {
            date: first ?? "",
            spamRate: 0.0004,
            spf: 1,
            dkim: 1,
            dmarc: 0.98,
            errors: { reject_low_ip_reputation: 2 },
          },
          {
            date: second ?? "",
            spamRate: 0.0006,
            spf: 1,
            dkim: 1,
            dmarc: 1,
            errors: { temp_fail_other: 1 },
          },
        ]);
        yield* fake.postmaster.setCompliance("example.com", {
          status: "COMPLIANT",
        });
        const verifiedBefore = (yield* fake.requests()).length;
        const verified = yield* call(
          "/v1/mail/sending-health/example.com/postmaster",
          { method: "POST" }
        );
        const verifyCalls = (yield* fake.requests())
          .slice(verifiedBefore)
          .filter((request) => request.path.startsWith("/v2/"))
          .map(({ method, path }) => `${method} ${path}`);
        const [stored] = yield* Effect.promise(() =>
          db
            .select({ postmaster: mailSendingDomain.postmaster })
            .from(mailSendingDomain)
            .where(eq(mailSendingDomain.domain, "example.com"))
        );

        expect(verified.body.postmaster).toEqual({
          _tag: "Verified",
          accountId,
        });
        expect(domainOf(verified.body)).toEqual({
          id: "postmaster",
          state: "good",
          title: "Google Postmaster",
          detail:
            "Spam rate 0.05% over the last 2 days. Google asks senders to stay under 0.1% and never reach 0.3%.",
          evidence:
            "spam rate 0.05% · SPF 100% · DKIM 100% · DMARC 99% · delivery errors 3 (reject_low_ip_reputation 2, temp_fail_other 1) · compliance: compliant",
        });
        expect(verifyCalls).toEqual([
          "GET /v2/domains/example.com",
          "POST /v2/domains/example.com:verify",
          "GET /v2/domains/example.com",
          "POST /v2/domains/example.com/domainStats:query",
          "GET /v2/domains/example.com/complianceStatus",
        ]);
        expect(stored?.postmaster).toEqual({
          status: "verified",
          accountId,
          days: [
            {
              date: first,
              spamRate: 0.0004,
              spf: 1,
              dkim: 1,
              dmarc: 0.98,
              deliveryErrors: { reject_low_ip_reputation: 2 },
            },
            {
              date: second,
              spamRate: 0.0006,
              spf: 1,
              dkim: 1,
              dmarc: 1,
              deliveryErrors: { temp_fail_other: 1 },
            },
          ],
          compliance: { state: "compliant" },
          pulledAt: expect.any(String),
        });

        yield* fake.postmaster.setStats("example.com", [
          { date: second ?? "", spamRate: 0.004 },
        ]);
        yield* fake.postmaster.setCompliance("example.com", {
          status: "NEEDS_WORK",
          reason: "SPAM_RATE_HIGH",
        });
        const pulled = yield* (yield* Postmaster).pullAll();
        const [afterPull] = (yield* call("/v1/mail/sending-health")).body;

        expect(pulled).toBe(1);
        expect(domainOf(afterPull)).toMatchObject({
          state: "action",
          evidence:
            "spam rate 0.4% · delivery errors 0 · compliance: needs work (SPAM_RATE_HIGH)",
        });

        expect((yield* askPermission()).status).toBe(204);
        yield* fake.consentAs("intruder@other.example");
        const wrong = yield* consentFlow(session, full);
        const afterWrong = yield* rowsOf(email);

        expect(wrong.location).toBe(
          "/settings/sending-health?error=wrong_account"
        );
        expect(afterWrong.accounts.map(({ id }) => id)).toEqual(
          connected.accounts.map(({ id }) => id)
        );
        expect(
          afterWrong.mailboxes.map(({ id, permissionRequestedAt }) => ({
            id,
            permissionRequestedAt,
          }))
        ).toEqual([{ id: accountId, permissionRequestedAt: null }]);

        yield* fake.refuseConsent();
        const denied = yield* consentFlow(session, full);

        expect(denied.location).toBe(`${RESULT}?error=access_denied`);
      }).pipe(Effect.scoped)
  );

  it.effect(
    "a domain another Google account owns asks the user to be added in Postmaster Tools",
    () =>
      Effect.gen(function* () {
        const fake = yield* GmailFake;
        const appFetch = yield* makeFetch;
        const session = browserSession(appFetch, API_ORIGIN, WEB_URL);
        yield* signUpAndOpen(session, "lee@acme.test");
        yield* fake.signInAs("lee@forbidden.example");
        yield* fake.postmaster.forbid("forbidden.example");
        yield* consentFlow(session, scopesFor(["mail", "postmaster"]));
        const [mailbox] = (yield* rowsOf("lee@acme.test")).mailboxes;
        const call = yield* apiClient(session);
        const setup = yield* call(
          "/v1/mail/sending-health/forbidden.example/postmaster",
          { method: "POST" }
        );
        yield* fake.signInAs(undefined);

        expect(setup.status).toBe(200);
        expect(setup.body.postmaster).toEqual({
          _tag: "Forbidden",
          accountId: mailbox?.id,
          email: "lee@forbidden.example",
        });
        expect(domainOf(setup.body)).toEqual({
          id: "postmaster",
          state: "not_applicable",
          title: "Google Postmaster",
          detail:
            "Another Google account owns this domain in Postmaster Tools.",
          evidence: "",
          fix: {
            summary:
              "Ask your admin to add you in Postmaster Tools: open postmaster.google.com, choose forbidden.example, open Manage users, add lee@forbidden.example, then check again.",
          },
        });
      }).pipe(Effect.scoped)
  );
});
