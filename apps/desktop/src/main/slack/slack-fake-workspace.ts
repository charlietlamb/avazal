import type { SlackResponse } from "./transport/slack-transport";

export const ok = (json: unknown): SlackResponse => ({
  ok: true,
  status: 200,
  json: { ok: true, ...(json as object) },
  retryAfterMs: null,
});

export const slackError = (error: string): SlackResponse => ({
  ok: true,
  status: 200,
  json: { ok: false, error },
  retryAfterMs: null,
});

export interface FakeWorkspace {
  readonly apps?: readonly Readonly<Record<string, unknown>>[];
  readonly bots?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly canConvert?: boolean;
  readonly channelPrefs?: Readonly<Record<string, unknown>>;
  readonly commandReplies?: Readonly<Record<string, string>>;
  readonly commands?: Readonly<
    Record<string, Readonly<Record<string, unknown>>>
  >;
  readonly connectInvites?: readonly Readonly<Record<string, unknown>>[];
  readonly triggers?: readonly Readonly<Record<string, unknown>>[];
}

export type Method = (params: Record<string, string>) => SlackResponse;

/* Session-only Slack methods behind channel details, keyed by Slack's own method names. */
export const workspaceMethods = (
  workspace: FakeWorkspace
): Readonly<Record<string, Method>> => ({
  "aiApps.list": () => ok({ apps: workspace.apps ?? [] }),
  "workflows.triggers.list": () => ok({ triggers: workspace.triggers ?? [] }),
  "conversations.listPrefs": () => ok({ prefs: workspace.channelPrefs ?? {} }),
  "commands.list": () => ok({ commands: workspace.commands ?? {} }),
  "bots.info": (params) => {
    const bot = workspace.bots?.[params.bot ?? ""];
    return bot === undefined ? slackError("bot_not_found") : ok({ bot });
  },
  "chat.command": (params) => {
    const name = params.command ?? "";
    if (workspace.commands?.[name] === undefined) {
      return slackError("invalid_command");
    }
    const response = workspace.commandReplies?.[name];
    return ok(response === undefined ? {} : { response });
  },
  "blocks.actions": (params) =>
    params.service_id && params.actions && params.container
      ? ok({})
      : slackError("invalid_arguments"),
  "connectInvites.list": () =>
    ok({ connect_invites: workspace.connectInvites ?? [] }),
  "subscriptions.thread.mark": (params) =>
    params.thread_ts === undefined || params.ts === undefined
      ? slackError("invalid_arguments")
      : ok({}),
  "conversations.convertToPrivate": (params) => {
    if (workspace.canConvert === false) {
      return slackError("restricted_action");
    }
    return params.channel === undefined
      ? slackError("channel_not_found")
      : ok({});
  },
});
