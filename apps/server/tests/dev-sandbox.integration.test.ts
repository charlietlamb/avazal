import { expect } from "bun:test";
import { Inbox } from "@avazal/ai/inbox";
import { ReplySender } from "@avazal/ai/send-reply";
import { SealedTables } from "@avazal/crypto/sealed-tables";
import { Database } from "@avazal/db/client";
import {
  googleSyncState,
  mailAccount,
  mailMessageBody,
} from "@avazal/db/schema";
import { type MailAccountId, toMailAccountId } from "@avazal/mail/account";
import { toMailMessageId } from "@avazal/mail/events";
import { MailJobs } from "@avazal/mail/mail-jobs";
import { MailSync } from "@avazal/mail/mail-sync";
import { NotifyMailbox } from "@avazal/mail/notify-mailbox";
import { MailBodies } from "@avazal/mail/sealed-tables";
import type { Session } from "@avazal/schema/principal";
import { it } from "@avazal/testing/effect-test";
import { eventually } from "@avazal/testing/eventually";
import { eq, sql } from "drizzle-orm";
import {
  Cause,
  Duration,
  Effect,
  Layer,
  Logger,
  TestClock,
  TestContext,
} from "effect";
import { makePushVerifier, PushVerifier } from "../src/adapters/push-verifier";
import { makeFetch } from "../src/app";
import { TEST_OWNER } from "../src/dev/seed/people";
import { seedTestOrg } from "../src/dev/seed/test-org";
import { accountState, workerHarness } from "./worker-harness";

const API = "http://127.0.0.1:3003";
const WEB = "http://localhost:3005";
const REPLY_SUBJECT = "Re: Pilot contract redlines";

const harness = (enabled: boolean) =>
  workerHarness({ enabled }).pipe(
    Layer.provideMerge(
      Layer.succeed(
        PushVerifier,
        makePushVerifier({
          jwksUrl: "http://127.0.0.1:9/certs",
          audience: "unused",
          serviceAccount: "unused",
        })
      )
    )
  );

const devSignIn = Effect.gen(function* () {
  const fetch = yield* makeFetch;
  return yield* Effect.promise(async () => {
    const response = await fetch(
      new Request(`${API}/api/dev/sign-in`, {
        method: "POST",
        headers: { origin: WEB },
      })
    );
    const cookie = (response.headers.getSetCookie()[0] ?? "").split(";")[0];
    const session = await fetch(
      new Request(`${API}/api/auth/get-session`, {
        headers: { cookie: cookie ?? "" },
      })
    );
    return {
      status: response.status,
      cookieName: cookie?.split("=")[0],
      session: (await session.json()) as {
        readonly session: { readonly activeOrganizationId: string };
        readonly user: { readonly email: string; readonly name: string };
      } | null,
    };
  });
}).pipe(Effect.scoped);

const cookieJar = () => {
  const cookies = new Map<string, string>();
  return {
    header: () =>
      [...cookies].map(([name, value]) => `${name}=${value}`).join("; "),
    keep: (response: Response) => {
      for (const set of response.headers.getSetCookie()) {
        const [pair = ""] = set.split(";");
        const [name = "", value = ""] = pair.split("=");
        if (value === "") {
          cookies.delete(name);
        } else {
          cookies.set(name, pair.slice(name.length + 1));
        }
      }
      return response;
    },
  };
};

const signedInDevices = Effect.gen(function* () {
  const fetch = yield* makeFetch;
  return yield* Effect.promise(async () => {
    const first = cookieJar();
    const call = (path: string, init: RequestInit = {}) =>
      Promise.resolve(
        fetch(
          new Request(`${API}${path}`, {
            ...init,
            headers: {
              origin: WEB,
              "content-type": "application/json",
              cookie: first.header(),
            },
          })
        )
      ).then(first.keep);
    await call("/api/dev/sign-in", { method: "POST" });
    await call("/api/auth/get-session");
    await fetch(
      new Request(`${API}/api/dev/sign-in`, {
        method: "POST",
        headers: { origin: WEB },
      })
    );
    await call("/api/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify({
        email: "second.device@personal.example",
        password: "correct-horse-battery-staple",
        name: "Riley Second",
      }),
    });
    await call("/v1/mail/threads?tab=all");
    await call("/api/auth/get-session");
    const listed = await call("/api/auth/multi-session/list-device-sessions");
    const sessions = (await listed.json()) as readonly {
      readonly user: { readonly email: string };
    }[];
    return sessions.map(({ user }) => user.email).sort();
  });
}).pipe(Effect.scoped);

interface LoggedFailure {
  readonly cause: string;
  readonly message: string;
}

const openFirstThread = <E, R>(afterSignIn: Effect.Effect<void, E, R>) =>
  Effect.gen(function* () {
    const logged: LoggedFailure[] = [];
    const capture = Logger.make<unknown, void>(({ message, cause }) => {
      logged.push({
        message: String(message),
        cause: Cause.isEmpty(cause) ? "" : Cause.pretty(cause),
      });
    });
    const fetch = yield* makeFetch.pipe(
      Effect.provide(Logger.replace(Logger.defaultLogger, capture))
    );
    const headers = yield* Effect.promise(async () => {
      const signedIn = await fetch(
        new Request(`${API}/api/dev/sign-in`, {
          method: "POST",
          headers: { origin: WEB },
        })
      );
      const cookie = (signedIn.headers.getSetCookie()[0] ?? "").split(";")[0];
      return { cookie: cookie ?? "", origin: WEB };
    });
    yield* afterSignIn;
    return yield* Effect.promise(async () => {
      const inbox = await fetch(
        new Request(`${API}/v1/mail/threads?tab=needs_reply`, { headers })
      );
      const { threads } = (await inbox.json()) as {
        readonly threads: readonly { readonly id: string }[];
      };
      const thread = await fetch(
        new Request(`${API}/v1/mail/threads/${threads[0]?.id}`, { headers })
      );
      return {
        status: thread.status,
        body: thread.status === 200 ? await thread.json() : await thread.text(),
        logged,
      };
    });
  }).pipe(Effect.scoped);

const resealBodies = Effect.gen(function* () {
  const db = yield* Database;
  const bodies = yield* Effect.promise(() =>
    db.select({ messageId: mailMessageBody.messageId }).from(mailMessageBody)
  );
  const resealed = yield* (yield* SealedTables).seal(
    MailBodies,
    bodies.map(({ messageId }) => ({
      messageId,
      accountId: "macc_another_mailbox",
      sealedText: "sealed under another mailbox key",
    }))
  );
  yield* Effect.promise(() =>
    Promise.all(
      resealed.map(({ messageId, sealedText }) =>
        db
          .update(mailMessageBody)
          .set({ sealedText })
          .where(eq(mailMessageBody.messageId, messageId))
      )
    )
  );
});

const snapshot = Effect.gen(function* () {
  const db = yield* Database;
  return yield* Effect.promise(async () => {
    const result = await db.execute<Record<string, unknown>>(sql`
      SELECT a.status, a.status_reason, a.token_failures, s.cursor,
        (SELECT count(*)::int FROM mail_threads) AS threads,
        (SELECT count(*)::int FROM mail_messages) AS messages,
        (SELECT count(*)::int FROM mail_message_bodies) AS bodies,
        (SELECT count(*)::int FROM mail_classifications) AS classifications,
        (SELECT count(*)::int FROM mail_drafts) AS drafts,
        (SELECT count(*)::int FROM smart_labels) AS labels,
        (SELECT count(*)::int FROM smart_label_assignments) AS assignments,
        (SELECT count(*)::int FROM sender_overrides) AS overrides
      FROM mail_accounts a JOIN google_sync_states s ON s.account_id = a.id`);
    return result.rows;
  });
});

const seededAccount = Effect.gen(function* () {
  const owner = yield* seedTestOrg;
  const db = yield* Database;
  const [row] = yield* Effect.promise(() =>
    db.select({ id: mailAccount.id }).from(mailAccount)
  );
  return { owner, accountId: toMailAccountId(row?.id) };
});

const messageIds = Effect.gen(function* () {
  const db = yield* Database;
  const result = yield* Effect.promise(() =>
    db.execute<{ id: string }>(sql`SELECT id FROM mail_messages`)
  );
  return result.rows.map(({ id }) => toMailMessageId(id));
});

const expireWatch = Effect.gen(function* () {
  const db = yield* Database;
  yield* Effect.promise(() =>
    db.update(googleSyncState).set({ watchExpiresAt: null })
  );
});

const runEveryJob = (accountId: MailAccountId) =>
  Effect.gen(function* () {
    const sync = yield* MailSync;
    const jobs = yield* MailJobs;
    yield* expireWatch;
    yield* sync.sweepStale();
    yield* sync.renewWatches();
    yield* sync.sync(accountId, "sweep");
    yield* sync.sync(accountId, "push");
    yield* sync.renewWatch(accountId);
    yield* sync.hydrateMessages(accountId, yield* messageIds);
    yield* sync.backfillPage(accountId, { phase: "headers" });
    yield* jobs.enqueue({ _tag: "SweepStale" });
    yield* jobs.enqueue({ _tag: "RenewWatches" });
    return yield* (yield* NotifyMailbox).notify({
      emailAddress: TEST_OWNER.email,
      historyId: "999",
    });
  });

const replyTarget = (owner: Session) =>
  Effect.gen(function* () {
    const inbox = yield* Inbox;
    const page = yield* inbox.page(owner, {
      tab: "needs_reply",
      label: undefined,
      folder: undefined,
      limit: 100,
    });
    const row = page.threads.find(({ subject }) => subject === REPLY_SUBJECT);
    const detail = row && (yield* inbox.thread(owner, row.id));
    const draft = detail?.draft;
    if (!(row && draft && draft.status._tag === "Ready")) {
      return yield* Effect.dieMessage("seeded ready draft missing");
    }
    return {
      threadId: row.id,
      draftId: draft.id,
      recipients: draft.recipients,
      body: draft.status.draft.body,
    };
  });

it.live(harness(true), 60_000)("sandbox jobs", (it) => {
  it.effect("dev sign-in seeds the test org and opens its session", () =>
    Effect.gen(function* () {
      const signedIn = yield* devSignIn;
      const db = yield* Database;
      const [organization] = yield* Effect.promise(() =>
        db.select({ id: mailAccount.organizationId }).from(mailAccount)
      );

      expect(signedIn.status).toBe(200);
      expect(signedIn.cookieName).toBe("avazal.session_token");
      expect(signedIn.session?.user).toMatchObject({
        email: TEST_OWNER.email,
        name: TEST_OWNER.name,
      });
      expect(signedIn.session?.session.activeOrganizationId).toBe(
        organization?.id as string
      );
    })
  );

  it.effect(
    "a test org sealed under keys the keyring cannot open is reseeded on sign-in",
    () =>
      Effect.gen(function* () {
        yield* seedTestOrg;
        yield* resealBodies;

        const opened = yield* openFirstThread(Effect.void);

        expect(opened.status).toBe(200);
        expect(opened.body).toMatchObject({
          thread: { subject: expect.any(String) },
          messages: expect.arrayContaining([
            expect.objectContaining({ text: expect.any(String) }),
          ]),
        });
        expect(opened.logged).toEqual([
          {
            message:
              "test org was sealed under keys this KMS cannot open, reseeding",
            cause: expect.stringContaining("OpenError"),
          },
          { message: "delivery failures recorded", cause: "" },
          { message: "delivery failures recorded", cause: "" },
          { message: "test org seeded", cause: "" },
        ]);
      })
  );

  it.effect("a thread handler defect is logged with its cause", () =>
    Effect.gen(function* () {
      yield* seedTestOrg;

      const opened = yield* openFirstThread(resealBodies);

      expect(opened.status).toBe(500);
      expect(opened.logged.map(({ message }) => message)).toContain(
        "http request failed"
      );
      expect(
        opened.logged.find(({ message }) => message === "http request failed")
          ?.cause
      ).toContain("OpenError");
    })
  );

  it.effect(
    "every scheduled job leaves a sandbox account Live and intact",
    () =>
      Effect.gen(function* () {
        const { accountId } = yield* seededAccount;
        const before = yield* snapshot;

        const notified = yield* runEveryJob(accountId);
        const settled = yield* eventually(
          accountState(accountId),
          (state) =>
            state?.backfillCompletedAt !== null &&
            (state?.watchExpiresAt?.getTime() ?? 0) > Date.now()
        );
        yield* Effect.sleep("3 seconds");
        const after = yield* snapshot;

        expect(notified).toBe(0);
        expect(settled?.status).toBe("Live");
        expect(after).toEqual(before);
        expect(before).toEqual([
          {
            status: "Live",
            status_reason: null,
            token_failures: 0,
            cursor: { _tag: "Sandbox", historyId: "0" },
            threads: 56,
            messages: 80,
            bodies: 80,
            classifications: 64,
            drafts: 4,
            labels: 3,
            assignments: 15,
            overrides: 1,
          },
        ]);
      })
  );

  it.effect("a sandbox reply moves the thread out of Needs reply", () =>
    Effect.gen(function* () {
      const { owner } = yield* seededAccount;
      const inbox = yield* Inbox;
      const target = yield* replyTarget(owner);

      yield* (yield* ReplySender).reply(owner, target.threadId, {
        draftId: target.draftId,
        recipients: target.recipients,
        body: target.body,
        gapValues: {},
      });
      const detail = yield* eventually(
        Effect.orDie(inbox.thread(owner, target.threadId)),
        (thread) => thread?.draft?.status._tag === "Sent"
      );
      const needsReply = yield* inbox.page(owner, {
        tab: "needs_reply",
        label: undefined,
        folder: undefined,
        limit: 100,
      });
      const twoDaysOn = yield* Effect.gen(function* () {
        yield* TestClock.setTime(Date.now() + Duration.toMillis("3 days"));
        return yield* inbox.page(owner, {
          tab: "waiting",
          label: undefined,
          folder: undefined,
          limit: 100,
        });
      }).pipe(Effect.provide(TestContext.TestContext));
      const sent = detail?.messages.at(-1);

      expect(needsReply.threads.map(({ id }) => id)).not.toContain(
        target.threadId
      );
      expect(needsReply.counts.needs_reply).toBe(9);
      expect(detail?.thread.tab).toBe("other");
      expect(detail?.draft?.status._tag).toBe("Sent");
      expect(detail?.messages).toHaveLength(8);
      expect(sent?.fromOwner).toBe(true);
      expect(sent?.to).toBe(
        "Daniel Ortiz <daniel@meridianfreight.com>, Sam Patel <sam@avazal.com>"
      );
      expect(sent?.text).toBe(
        `${target.body}\n\n-- \nCharlie Lamb\nAvazal Test`
      );
      expect(
        twoDaysOn.threads
          .filter(({ id }) => id === target.threadId)
          .map(({ tab }) => tab)
      ).toEqual(["waiting"]);
    })
  );
});

it.live(harness(false), 60_000)("sandbox disabled", (it) => {
  it.effect("dev sign-in is not registered", () =>
    Effect.gen(function* () {
      const signedIn = yield* devSignIn;

      expect(signedIn.status).toBe(404);
      expect(signedIn.session).toBeNull();
    })
  );

  it.effect("a sandbox account fails closed without changing", () =>
    Effect.gen(function* () {
      const { owner, accountId } = yield* seededAccount;
      const target = yield* replyTarget(owner);
      const before = yield* snapshot;

      yield* runEveryJob(accountId);
      yield* Effect.sleep("3 seconds");
      const failure = yield* Effect.flip(
        (yield* ReplySender).reply(owner, target.threadId, {
          draftId: target.draftId,
          recipients: target.recipients,
          body: target.body,
          gapValues: {},
        })
      );
      const after = yield* snapshot;

      expect(failure._tag).toBe("ProviderUnavailable");
      expect(after).toEqual(before);
      expect((yield* accountState(accountId))?.watchExpiresAt).toBeNull();
    })
  );
});

it.live(harness(true), 60_000)("dev sign-in sessions", (it) => {
  it.effect(
    "a dev sign-in on another device leaves this device's sessions listed",
    () =>
      Effect.gen(function* () {
        expect(yield* signedInDevices).toEqual([
          TEST_OWNER.email,
          "second.device@personal.example",
        ]);
      })
  );
});
