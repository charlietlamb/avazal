import { expect, test } from "bun:test";
import { Schema } from "effect";
import {
  BOT_EVENTS,
  BOT_SCOPES,
  MESSAGE_SHORTCUT,
  OPTIONAL_USER_SCOPES,
  SLACK_CONNECT_PROVIDER_ID,
  SLACK_SIGNIN_PROVIDER_ID,
  SLACK_SIGNIN_SCOPES,
  UNFURL_DOMAIN,
  USER_SCOPES,
} from "../src/auth/scopes";
import { SLACK_PROVIDER_ID } from "../src/transport/wire";

const Manifest = Schema.Struct({
  features: Schema.Struct({
    app_home: Schema.Struct({
      home_tab_enabled: Schema.Boolean,
      messages_tab_enabled: Schema.Boolean,
    }),
    shortcuts: Schema.Array(
      Schema.Struct({ type: Schema.String, callback_id: Schema.String })
    ),
    unfurl_domains: Schema.Array(Schema.String),
  }),
  oauth_config: Schema.Struct({
    redirect_urls: Schema.Array(Schema.String),
    scopes: Schema.Struct({
      user: Schema.Array(Schema.String),
      user_optional: Schema.Array(Schema.String),
      bot: Schema.Array(Schema.String),
    }),
  }),
  settings: Schema.Struct({
    event_subscriptions: Schema.Struct({
      bot_events: Schema.Array(Schema.String),
    }),
    interactivity: Schema.Struct({ is_enabled: Schema.Boolean }),
  }),
});

const UNUSED_SCOPES = ["team.billing:read", "team.preferences:read"] as const;

const UNUSED_BOT_SCOPES = ["emoji:read"] as const;

const LEDGER_BOT_SCOPES = ["channels:join"] as const;
const LEDGER_BOT_EVENTS = [
  "message.channels",
  "member_joined_channel",
  "member_left_channel",
  "channel_left",
  "channel_rename",
  "channel_archive",
  "channel_unarchive",
  "channel_deleted",
  "channel_shared",
  "channel_unshared",
] as const;
const LEDGER_CALLBACK_PATH = "/api/ledger/slack/callback";

const manifestOf = async (name: string) =>
  Schema.decodeUnknownSync(Manifest)(
    Bun.YAML.parse(
      await Bun.file(
        new URL(`../../../infra/slack/${name}`, import.meta.url)
      ).text()
    )
  );

const manifests = await Promise.all([
  manifestOf("manifest.dev.yml"),
  manifestOf("manifest.prod.yml"),
]);

test("each manifest grants exactly the scopes we request", () => {
  for (const manifest of manifests) {
    expect(manifest.oauth_config.scopes.user.toSorted()).toEqual(
      [...USER_SCOPES, ...SLACK_SIGNIN_SCOPES].toSorted()
    );
    expect(manifest.oauth_config.scopes.user_optional.toSorted()).toEqual(
      [...OPTIONAL_USER_SCOPES].toSorted()
    );
  }
});

test("each manifest lists every OAuth callback, including Slack sign-in and the Ledger", () => {
  for (const manifest of manifests) {
    expect(
      manifest.oauth_config.redirect_urls.map((url) => new URL(url).pathname)
    ).toEqual(
      [SLACK_PROVIDER_ID, SLACK_CONNECT_PROVIDER_ID, SLACK_SIGNIN_PROVIDER_ID]
        .map((id) => `/api/auth/oauth2/callback/${id}`)
        .concat(LEDGER_CALLBACK_PATH)
    );
  }
});

test("each manifest grants exactly the bot scopes and events Workspace and the Ledger use", () => {
  for (const manifest of manifests) {
    expect(manifest.oauth_config.scopes.bot.toSorted()).toEqual(
      [...BOT_SCOPES, ...LEDGER_BOT_SCOPES].toSorted()
    );
    expect(manifest.settings.event_subscriptions.bot_events.toSorted()).toEqual(
      [...BOT_EVENTS, ...LEDGER_BOT_EVENTS].toSorted()
    );
  }
});

test("each manifest turns on Home, interactivity, the shortcut and unfurls", () => {
  for (const { features, settings } of manifests) {
    expect(features.app_home).toEqual({
      home_tab_enabled: true,
      messages_tab_enabled: true,
    });
    expect(features.shortcuts).toEqual([
      { type: "message", callback_id: MESSAGE_SHORTCUT },
    ]);
    expect(features.unfurl_domains).toEqual([UNFURL_DOMAIN]);
    expect(settings.interactivity.is_enabled).toBe(true);
  }
});

test("scopes no method needs are never requested", () => {
  for (const scope of UNUSED_SCOPES) {
    expect(USER_SCOPES).not.toContain(scope);
  }
  for (const scope of UNUSED_BOT_SCOPES) {
    expect(BOT_SCOPES).not.toContain(scope);
  }
});
