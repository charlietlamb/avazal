import { AuthConfig } from "@avazal/auth/config";
import { AccountDeletionLive } from "@avazal/auth/deletion/account-deletion";
import {
  MemberAccounts,
  MemberLifecycleLive,
} from "@avazal/auth/membership/member-lifecycle";
import { CryptoMemoryKmsLive } from "@avazal/crypto/layers";
import { Database } from "@avazal/db/client";
import { session } from "@avazal/db/schema";
import { Email, EmailSendFailed } from "@avazal/email";
import { type Envelope, JobQueue } from "@avazal/jobs";
import { seedOrganization } from "@avazal/testing/fixtures";
import { TestDatabase } from "@avazal/testing/test-database";
import { Effect, Layer, Redacted, TestContext } from "effect";
import { OrganizationRemoverLive } from "../../src/accounts/deletion-live";
import { AccountJobsLive } from "../../src/accounts/jobs";
import { OrganizationDeletionLive } from "../../src/keys/repositories/organization-deletion-live";
import { OrganizationRemovalLive } from "../../src/organizations/organization-removal";
import { TestBilling } from "../test-billing";

export const START = new Date("2026-01-01T00:00:00Z");
export const revoked: string[] = [];
export const notifications: {
  email: string;
  deletionDate: string;
  url: string;
}[] = [];
export const queued: Envelope[] = [];
const removal = OrganizationRemoverLive.pipe(
  Layer.provideMerge(OrganizationRemovalLive),
  Layer.provide(OrganizationDeletionLive),
  Layer.provideMerge(TestBilling)
);
const services = AccountDeletionLive.pipe(
  Layer.provide(removal),
  Layer.provide(
    MemberLifecycleLive.pipe(
      Layer.provide(
        Layer.succeed(MemberAccounts, {
          deactivate: ({ userId }) =>
            Effect.sync(() => {
              revoked.push(userId);
            }),
        })
      )
    )
  ),
  Layer.provide(
    Layer.succeed(Email, {
      sendMagicLink: () => Effect.void,
      sendInvitation: () => Effect.void,
      sendAccountDeletionScheduled: (input) =>
        Effect.gen(function* () {
          notifications.push(input);
          if (input.email.startsWith("notificationfailure")) {
            return yield* new EmailSendFailed({
              kind: "account deletion",
              reason: "test",
            });
          }
        }),
    })
  ),
  Layer.provide(
    Layer.succeed(AuthConfig, {
      url: "https://avazal.test",
      secret: Redacted.make("test"),
      trustedOrigins: [],
      google: undefined,
      github: undefined,
      gmail: undefined,
    })
  )
);
const queue = Layer.succeed(JobQueue, {
  send: (envelope) =>
    Effect.sync(() => {
      queued.push(envelope);
    }),
  sendBatch: (envelopes) =>
    Effect.sync(() => {
      queued.push(...envelopes);
    }),
  consume: () => Effect.never,
});
export const AccountHarness = AccountJobsLive.pipe(
  Layer.provideMerge(services),
  Layer.provide(queue),
  Layer.provideMerge(TestContext.TestContext),
  Layer.provideMerge(CryptoMemoryKmsLive),
  Layer.provideMerge(TestDatabase)
);

export const seedAccount = (slug: string) =>
  Effect.gen(function* () {
    const actor = yield* seedOrganization(slug);
    const db = yield* Database;
    const sessionId = `session_${slug}`;
    yield* Effect.promise(() =>
      db.insert(session).values({
        id: sessionId,
        userId: actor.userId,
        token: `token_${slug}`,
        createdAt: START,
        updatedAt: START,
        expiresAt: new Date(START.getTime() + 30 * 86_400_000),
        activeOrganizationId: actor.organizationId,
      })
    );
    return { ...actor, sessionId };
  });
