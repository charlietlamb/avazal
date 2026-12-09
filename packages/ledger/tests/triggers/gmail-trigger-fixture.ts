import { sql } from "drizzle-orm";
import { Clock, Effect, Schema } from "effect";
import { LedgerDatabase } from "../../src/db/ledger-database";
import { OrganizationId, TriggerId } from "../../src/schema/ids";
import { personOf } from "../../src/schema/person-of";
import { GMAIL_RESULT, LedgerTriggerDraft } from "../../src/schema/trigger";
import {
  bindGmail,
  disconnectGmail,
} from "../../src/sources/gmail/gmail-connections";
import { GmailFeed } from "../../src/sources/gmail/gmail-feed";
import { hashedId } from "../../src/store/event-version";
import { Viewer } from "../../src/store/viewer";
import { GMAIL_RECEIVED_TYPE } from "../../src/triggers/catalogue";
import { gmailArmOf } from "../../src/triggers/store/gmail-arming";
import { insertTrigger } from "../../src/triggers/store/trigger-repository";
import { live, note, replay } from "../support/notes";
import { append, execute, rows } from "../support/test-store";

export const boundaryRows = (
  orgId: string,
  userId: string,
  mailboxId: string
) =>
  rows<{
    oauth_id: string;
    generation: string;
    version: string;
    email: string;
    history: string;
  }>(
    sql`select a.id oauth_id, a.gmail_grant_generation::text generation, a.gmail_credential_version::text version, m.email,
      m.sync_cursor->>'historyId' history
      from public.mail_accounts m join public.account a on a.id = m.auth_account_id
      where m.organization_id = ${orgId} and m.user_id = ${userId} and m.id = ${mailboxId}`
  );

const mailScope = "https://www.googleapis.com/auth/gmail.modify";
const sealed = sql`decode('00', 'hex')`;

export const seedGmail = (name: string) =>
  Effect.gen(function* () {
    const orgId = OrganizationId.make(`org_${name}`);
    const userId = `user_${name}`;
    const peer = `peer_${name}`;
    const mailboxId = `mailbox_${name}`;
    const oauthId = `oauth_${name}`;
    const threadId = `thread_${name}`;
    const email = `${name}@example.test`;
    yield* execute(sql`insert into public.organization (id, name, slug, created_at)
      values (${orgId}, ${name}, ${name}, now())`);
    yield* execute(sql`insert into public."user" (id, name, email, email_verified, created_at, updated_at)
      values (${userId}, 'Owner', ${email}, true, now(), now()),
             (${peer}, 'Peer', ${`${peer}@example.test`}, true, now(), now())`);
    yield* execute(sql`insert into public.member (id, organization_id, user_id, role, created_at)
      values (${userId}, ${orgId}, ${userId}, 'owner', now()),
             (${peer}, ${orgId}, ${peer}, 'member', now())`);
    yield* execute(sql`insert into public.account (id, account_id, provider_id, user_id, scope, created_at, updated_at)
      values (${oauthId}, ${oauthId}, 'gmail', ${userId}, ${mailScope}, now(), now())`);
    yield* execute(sql`insert into public.mail_accounts
      (id, organization_id, user_id, auth_account_id, email, provider, scope, status, backfill_completed_at, sync_cursor, created_at, updated_at)
      values (${mailboxId}, ${orgId}, ${userId}, ${oauthId}, ${email}, 'gmail', ${mailScope}, 'Live', now(),
        '{"_tag":"Gmail","historyId":"100"}'::jsonb, now(), now())`);
    yield* execute(sql`insert into public.mail_threads
      (id, organization_id, account_id, provider_thread_id, subject, snippet, last_message_at)
      values (${threadId}, ${orgId}, ${mailboxId}, ${threadId}, ${sealed}, ${sealed}, now())`);

    const db = yield* LedgerDatabase;
    const source = yield* bindGmail(
      db,
      { orgId, person: personOf(userId), userId },
      { id: mailboxId, email },
      new Date(yield* Clock.currentTimeMillis)
    );
    const draft = (title = "Gmail arrives") =>
      Schema.decodeUnknownSync(LedgerTriggerDraft)({
        name: title,
        scope: "personal",
        when: { sources: [{ _tag: "GmailReceived", mailboxId }] },
        prompt: GMAIL_RESULT,
        routes: [{ _tag: "InAvazal" }],
      });

    const grant = Effect.map(
      boundaryRows(orgId, userId, mailboxId),
      ([row]) => {
        if (row === undefined) {
          throw new Error("Missing Gmail boundary fixture");
        }
        return row.generation;
      }
    );
    const advance = (history: number) =>
      execute(sql`update public.mail_accounts
        set sync_cursor = jsonb_build_object('_tag', 'Gmail', 'historyId', ${String(history)}::text)
        where id = ${mailboxId}`);
    const publish = (id: string, mode: "live" | "replay" = "live") =>
      append(
        orgId,
        (mode === "live" ? live : replay)(source, [
          note(id, {
            subject: `gmail:${id}`,
            type: GMAIL_RECEIVED_TYPE,
            title: "Private subject",
            text: "Private body",
            data: { mailbox: email, from: "private-sender@example.test" },
          }),
        ])
      );
    const receive = (
      id: string,
      history: number,
      {
        generation,
        internalDate,
        mode,
      }: { generation?: string; internalDate?: Date; mode?: "replay" } = {}
    ) =>
      Effect.gen(function* () {
        const currentGrant = generation ?? (yield* grant);
        yield* execute(sql`insert into public.mail_messages
          (id, organization_id, account_id, thread_id, provider_message_id, from_address, to_address, cc_address,
            headers, subject, snippet, internal_date, synced_at, gmail_added_grant_generation, gmail_added_history_id)
          values (${`${mailboxId}_${id}`}, ${orgId}, ${mailboxId}, ${threadId}, ${id}, ${sealed}, ${sealed},
            ${sealed}, ${sealed}, ${sealed}, ${sealed},
            coalesce(${internalDate?.toISOString() ?? null}::timestamptz, clock_timestamp() + interval '1 second'), now(),
            ${currentGrant}::uuid, ${String(history)})`);
        yield* advance(history);
        return yield* publish(id, mode);
      });
    const viewer = {
      orgId,
      principal: userId,
      person: personOf(userId),
      session: true,
    };
    return {
      ownerId: viewer.person,
      seedLegacy: Effect.gen(function* () {
        const feed = yield* GmailFeed;
        const gmailArm = yield* gmailArmOf(db, feed, viewer, mailboxId);
        const id = TriggerId.make(hashedId("trg", orgId, name));
        const now = new Date(yield* Clock.currentTimeMillis);
        if (
          gmailArm === undefined ||
          !(yield* insertTrigger(db, orgId, {
            draft: draft(),
            enabled: true,
            gmailArm,
            id,
            now,
            ownerId: viewer.person,
          }))
        ) {
          return yield* Effect.dieMessage(
            "Could not seed legacy Gmail trigger"
          );
        }
        return id;
      }),
      connectSlack: Effect.zipRight(
        execute(sql`insert into ledger.sources
          (org_id, id, kind, name, created_by, granted_at, created_at)
          values (${orgId}, 'slack', 'slack', 'Slack', ${userId}, now(), now())`),
        Effect.zipRight(
          execute(sql`insert into ledger.slack_installs
            (org_id, source_id, workspace_key, api_app_id, team_id, is_enterprise_install, installed_by, installed_at)
            values (${orgId}, 'slack', ${orgId}, 'A_TEST', 'T_TEST', false, ${userId}, now())`),
          execute(sql`insert into ledger.slack_connections
            (org_id, source_id, slack_user_id, user_id, person_id, token, scopes, bot, bot_grant_generation, connected_at)
            values (${orgId}, 'slack', 'U_OWNER', ${userId}, ${personOf(userId)}, ${sealed}, '{}', false, null, now()),
                   (${orgId}, 'slack', 'U_BOT', ${userId}, ${personOf(userId)}, ${sealed}, '{}', true, gen_random_uuid(), now())`)
        )
      ),
      reconnectSlack: execute(sql`update ledger.slack_installs
        set disabled_at = null where org_id = ${orgId}`),
      disconnectSlack: execute(sql`update ledger.slack_installs
        set disabled_at = now() where org_id = ${orgId}`),
      asOwner: Effect.provideService(Viewer, viewer),
      asPeer: Effect.provideService(Viewer, {
        orgId,
        principal: peer,
        person: personOf(peer),
        session: true,
      }),
      draft,
      grant,
      orgId,
      publish,
      receive,
      hideSource: disconnectGmail(db, orgId, source),
      startDisconnect: execute(sql`update public.mail_accounts
        set disconnect_started_at = now() where id = ${mailboxId}`).pipe(
        Effect.provideService(LedgerDatabase, db)
      ),
      relink: execute(
        sql`update public.account set access_token = 'replacement' where id = ${oauthId}`
      ),
    };
  });
