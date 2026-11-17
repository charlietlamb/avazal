import { Database } from "@avazal/db/client";
import { Email } from "@avazal/email";
import {
  AccountConfirmationMismatch,
  type AccountDeletionStatus,
  OwnershipTransferRequired,
} from "@avazal/schema/account";
import type { ReauthenticationRequired } from "@avazal/schema/organization";
import type { Member } from "@avazal/schema/principal";
import { HttpApiError } from "@effect/platform";
import { Clock, Context, Effect, Layer } from "effect";
import { AuthConfig } from "../config";
import { MemberLifecycle } from "../membership/member-lifecycle";
import {
  accountRepository,
  DELETION_DELAY,
  withAccountLock,
} from "./account-repository";
import { requireFreshSession } from "./fresh-session";
import { OrganizationRemover } from "./organization-remover";

type RequestError =
  | AccountConfirmationMismatch
  | OwnershipTransferRequired
  | ReauthenticationRequired
  | HttpApiError.NotFound;
export class AccountDeletion extends Context.Tag(
  "@avazal/auth/AccountDeletion"
)<
  AccountDeletion,
  {
    readonly request: (
      actor: Member,
      confirmation: string
    ) => Effect.Effect<AccountDeletionStatus, RequestError>;
    readonly cancel: (userId: string) => Effect.Effect<AccountDeletionStatus>;
    readonly status: (userId: string) => Effect.Effect<AccountDeletionStatus>;
    readonly sweep: Effect.Effect<readonly string[]>;
    readonly run: (userId: string) => Effect.Effect<boolean>;
  }
>() {}

export const AccountDeletionLive = Layer.effect(
  AccountDeletion,
  Effect.gen(function* () {
    const db = yield* Database;
    const repo = accountRepository(db);
    const email = yield* Email;
    const config = yield* AuthConfig;
    const lifecycle = yield* MemberLifecycle;
    const organizations = yield* OrganizationRemover;
    const status = (id: string) =>
      repo.find(id).pipe(
        Effect.map((row) => ({
          scheduledAt: row?.deletionRequestedAt
            ? new Date(
                row.deletionRequestedAt.getTime() + DELETION_DELAY
              ).toISOString()
            : null,
        })),
        Effect.withSpan("AccountDeletion.status")
      );
    const request = (actor: Member, confirmation: string) =>
      withAccountLock(
        db,
        actor.userId,
        Effect.gen(function* () {
          yield* requireFreshSession(actor).pipe(
            Effect.provideService(Database, db)
          );
          const row = yield* repo.find(actor.userId);
          if (!row) {
            return yield* new HttpApiError.NotFound();
          }
          if (confirmation.toLowerCase() !== row.email.toLowerCase()) {
            return yield* new AccountConfirmationMismatch();
          }
          if (row.deletionRequestedAt) {
            return yield* status(actor.userId);
          }
          const memberships = yield* repo.memberships(actor.userId);
          if (memberships.some((membership) => membership.blocked)) {
            return yield* new OwnershipTransferRequired();
          }
          const now = yield* Clock.currentTimeMillis;
          yield* repo.schedule(actor.userId, now);
          yield* email
            .sendAccountDeletionScheduled({
              email: row.email,
              deletionDate: new Date(now + DELETION_DELAY).toISOString(),
              url: `${config.url}/settings/profile`,
            })
            .pipe(
              Effect.catchAll(() =>
                Effect.logWarning("account deletion notification failed")
              )
            );
          yield* Effect.logInfo("account deletion scheduled");
          return yield* status(actor.userId);
        })
      ).pipe(
        Effect.withSpan("AccountDeletion.request"),
        Effect.annotateLogs({ userId: actor.userId })
      );
    const cancel = (id: string) =>
      withAccountLock(
        db,
        id,
        repo
          .cancel(id)
          .pipe(
            Effect.zipRight(Effect.logInfo("account deletion cancelled")),
            Effect.zipRight(status(id))
          )
      ).pipe(
        Effect.withSpan("AccountDeletion.cancel"),
        Effect.annotateLogs({ userId: id })
      );
    const run = (id: string) =>
      withAccountLock(
        db,
        id,
        Effect.gen(function* () {
          const row = yield* repo.find(id);
          const now = yield* Clock.currentTimeMillis;
          if (
            !row?.deletionRequestedAt ||
            row.deletionRequestedAt.getTime() > now - DELETION_DELAY
          ) {
            return true;
          }
          const memberships = yield* repo.memberships(id);
          if (memberships.some((membership) => membership.blocked)) {
            yield* Effect.logWarning(
              "account deletion deferred: ownership transfer required"
            );
            return false;
          }
          for (const membership of memberships) {
            if (membership.onlyMember) {
              yield* organizations.remove(membership.organizationId);
            } else {
              yield* Effect.promise(() =>
                lifecycle.gone({
                  organizationId: membership.organizationId,
                  userId: id,
                })
              );
              yield* repo.leave(membership.id);
            }
          }
          yield* repo.erase(id);
          yield* Effect.logInfo("account deleted");
          return true;
        }).pipe(
          Effect.catchAll((error) =>
            Effect.logWarning("account deletion deferred", error._tag).pipe(
              Effect.as(false)
            )
          )
        )
      ).pipe(
        Effect.withSpan("AccountDeletion.run"),
        Effect.annotateLogs({ userId: id })
      );
    return AccountDeletion.of({
      request,
      cancel,
      status,
      run,
      sweep: Clock.currentTimeMillis.pipe(
        Effect.flatMap(repo.due),
        Effect.map((rows) => rows.map((row) => row.id)),
        Effect.withSpan("AccountDeletion.sweep")
      ),
    });
  })
);
