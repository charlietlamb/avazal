import type { PublicAccount } from "@avazal/schema/public/accounts";
import { Effect } from "effect";
import type { InternalClient } from "../internal-api";

export type AccountSource = (
  api: InternalClient
) => Effect.Effect<readonly PublicAccount[], unknown>;

const slack: AccountSource = (api) =>
  Effect.map(api.chatWorkspaces.list(), (connections) =>
    connections.map(({ workspace, account }) => ({
      id: workspace.id,
      url:
        workspace.domain === null
          ? null
          : `https://${workspace.domain}.slack.com`,
      source: "slack" as const,
      name: workspace.name,
      status: workspace.status,
      provider: {
        _tag: "slack" as const,
        domain: workspace.domain,
        memberId: account.memberId,
      },
    }))
  );

const sendAsOf = (api: InternalClient, accountId: string) =>
  api.compose.senders({ urlParams: { accountId } }).pipe(
    Effect.map(({ aliases }) => aliases),
    Effect.orElseSucceed(() => [])
  );

const gmail: AccountSource = (api) =>
  Effect.flatMap(api.mailSettings.mailboxes(), (mailboxes) =>
    Effect.forEach(mailboxes, (mailbox) =>
      Effect.map(sendAsOf(api, mailbox.id), (sendAs) => ({
        id: mailbox.id,
        url: null,
        source: "gmail" as const,
        name: mailbox.email ?? mailbox.id,
        status: mailbox.status,
        provider: { _tag: "gmail" as const, sendAs },
      }))
    )
  );

const calendars: AccountSource = (api) =>
  Effect.map(api.calendar.listCalendars(), (found) =>
    found.map((calendar) => ({
      id: calendar.id,
      url: null,
      source: "google-calendar" as const,
      name: calendar.summary,
      status: "connected",
      provider: {
        _tag: "google-calendar" as const,
        mailbox: calendar.accountId,
        shown: calendar.selected,
        primary: calendar.primary,
        timeZone: calendar.timeZone,
      },
    }))
  );

const linear: AccountSource = (api) =>
  Effect.map(api.linearConnection.status(), ({ configured, workspace }) =>
    configured
      ? [
          {
            id: "linear",
            url:
              workspace === null
                ? null
                : `https://linear.app/${workspace.urlKey}`,
            source: "linear" as const,
            name: workspace?.name ?? "Linear",
            status: "connected",
            provider: {
              _tag: "linear" as const,
              workspace: workspace?.name ?? null,
            },
          },
        ]
      : []
  );

const github: AccountSource = (api) =>
  Effect.map(api.githubWork.status(), ({ installations }) =>
    installations > 0
      ? [
          {
            id: "github",
            url: "https://github.com",
            source: "github" as const,
            name: "GitHub",
            status: "connected",
            provider: { _tag: "github" as const, installations },
          },
        ]
      : []
  );

const quietly =
  (source: AccountSource): AccountSource =>
  (api) =>
    Effect.orElseSucceed(source(api), () => []);

export const accountSources = {
  slack: quietly(slack),
  gmail: quietly(gmail),
  "google-calendar": quietly(calendars),
  linear: quietly(linear),
  github: quietly(github),
} as const satisfies Record<string, AccountSource>;
