import { providerOrigin } from "@avazal/config";
import type { SourceConnectorsShape } from "@avazal/ledger/api/sources/source-connectors";
import { notFound } from "@avazal/ledger/api/sources/source-guards";
import { LedgerDatabase } from "@avazal/ledger/db/ledger-database";
import { PersonRequired } from "@avazal/ledger/schema/api-errors";
import {
  bindGmail,
  disconnectGmail,
  gmailConnections,
  setGmailLabels,
} from "@avazal/ledger/sources/gmail/gmail-connections";
import { GmailFeed } from "@avazal/ledger/sources/gmail/gmail-feed";
import {
  choosableLabels,
  GMAIL_LABELS,
} from "@avazal/ledger/sources/gmail/gmail-labels";
import { NotChoosable } from "@avazal/ledger/sources/slack/targets/choice";
import { Clock, Effect, Option } from "effect";

const sourcesUrl = (origin: string, outcome: string, source?: string) =>
  new URL(
    `/sources?${new URLSearchParams({ gmail: outcome, ...(source ? { source } : {}) })}`,
    origin
  ).href;

export const makeGmailConnector = Effect.gen(function* () {
  const db = yield* LedgerDatabase;
  const feed = yield* GmailFeed;
  const origin = yield* Effect.orDie(
    providerOrigin("LEDGER_SITE_ORIGIN", "https://www.avazal.com")
  );
  const labelsOf = (orgId: string, sourceId: string) =>
    Effect.flatMap(gmailConnections(db, orgId), (rows) =>
      Option.match(
        Option.fromNullable(rows.find((row) => row.source_id === sourceId)),
        { onNone: () => Effect.fail(notFound), onSome: Effect.succeed }
      )
    );
  const connector: SourceConnectorsShape["gmail"] = {
    available: true,
    personal: true,
    connect: (caller) =>
      Effect.gen(function* () {
        if (caller.sessionId === undefined) {
          return yield* new PersonRequired({
            hint: "Connect Gmail from Sources in the Avazal web app.",
          });
        }
        const mailboxes = yield* feed.mailboxes(caller.orgId, caller.principal);
        const now = new Date(yield* Clock.currentTimeMillis);
        const bound = yield* Effect.forEach(mailboxes, (mailbox) =>
          bindGmail(
            db,
            {
              orgId: caller.orgId,
              person: caller.person,
              userId: caller.principal,
            },
            mailbox,
            now
          )
        );
        return bound.length === 0
          ? sourcesUrl(origin, "link")
          : sourcesUrl(origin, "connected", bound[0]);
      }),
    details: ({ orgId }) =>
      Effect.map(
        gmailConnections(db, orgId),
        (rows) =>
          new Map(
            rows.map((row) => [
              row.source_id,
              {
                ...(row.state === "disconnected"
                  ? { status: "disconnected" as const }
                  : {}),
                detail: { email: row.email, labels: row.labels },
              },
            ])
          )
      ),
    disconnect: ({ orgId }, sourceId) => disconnectGmail(db, orgId, sourceId),
    targets: {
      adminOnly: false,
      list: ({ orgId }, sourceId) =>
        Effect.map(labelsOf(orgId, sourceId), ({ labels }) => ({
          items: GMAIL_LABELS.map(({ id, name }) => ({
            id,
            name,
            recorded: labels.includes(id),
          })),
          nextCursor: null,
        })),
      set: (caller, sourceId, ids) =>
        choosableLabels(ids)
          ? Effect.flatMap(
              setGmailLabels(db, caller.orgId, sourceId, ids),
              (set) => (set ? Effect.void : Effect.fail(notFound))
            )
          : Effect.fail(
              new NotChoosable({
                hint: "Choose at least one of Inbox, Important or Starred.",
              })
            ),
    },
  };
  return connector;
});
