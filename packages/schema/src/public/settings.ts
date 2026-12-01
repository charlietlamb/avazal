import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { ReactionSignals } from "../assistant/home";
import { SchedulingPreferences, TimeZone } from "../calendar/scheduling";
import { DefaultAgent } from "../chat/messages/saved";
import { AiSettings } from "../mail/ai";
import { AgentAuthentication } from "./agent-authentication";
import { rpc } from "./rpc";

const strict = { parseOptions: { onExcessProperty: "error" } } as const;

const SlackDm = Schema.Struct({ slackDm: Schema.Boolean }).annotations(strict);

export const SETTING_SECTIONS = [
  "drafting",
  "availability",
  "calendars",
  "assistant",
] as const;

const Assistant = Schema.Struct({
  reactionSignals: ReactionSignals,
  defaultAgent: Schema.NullOr(DefaultAgent),
  notices: Schema.Struct({ urgent: SlackDm, agent: SlackDm }),
});

const AssistantPatch = Schema.Struct({
  reactionSignals: Schema.optionalWith(ReactionSignals, { exact: true }),
  defaultAgent: Schema.optionalWith(Schema.NullOr(DefaultAgent), {
    exact: true,
  }),
  notices: Schema.optionalWith(
    Schema.Struct({
      urgent: Schema.optionalWith(SlackDm, { exact: true }),
      agent: Schema.optionalWith(SlackDm, { exact: true }),
    }).annotations(strict),
    { exact: true }
  ),
}).annotations(strict);
export type AssistantPatch = typeof AssistantPatch.Type;

const Calendars = Schema.Struct({
  shown: Schema.Array(Schema.String).annotations({
    description:
      "Ids of the calendars Avazal shows, from accounts_list with source google-calendar.",
  }),
});

export const Settings = Schema.Struct({
  drafting: Schema.NullOr(AiSettings).annotations({
    description:
      "Whether Avazal drafts email replies for you, and the instructions it follows. null when mail is off.",
  }),
  availability: Schema.NullOr(SchedulingPreferences).annotations({
    description:
      "Time zone, working hours, focus blocks, usual meeting length, buffer and minimum notice. Hours are minutes after midnight in timeZone. null when calendar is off.",
  }),
  calendars: Calendars,
  assistant: Assistant.annotations({
    description:
      "Reaction signals, the default agent, and whether urgent asks and agent reports reach you as a Slack DM.",
  }),
});
export type Settings = typeof Settings.Type;

export const SettingsPatch = Schema.Struct({
  drafting: Schema.optional(AiSettings).annotations({
    description: "Pass both fields; instructions are at most 2,000 characters.",
  }),
  availability: Schema.optional(SchedulingPreferences).annotations({
    description:
      "Replaces your scheduling preferences: read them with settings_get first and change only what you need.",
  }),
  calendars: Schema.optional(Calendars).annotations({
    description: "Shows exactly these calendars and hides the rest.",
  }),
  assistant: Schema.optional(AssistantPatch),
});
export type SettingsPatch = typeof SettingsPatch.Type;

export class PublicSettingsApi extends HttpApiGroup.make("settings")
  .add(
    rpc("settings", "get", {
      scope: "settings:read",
      risk: "read",
      summary: "Read my settings",
      description:
        "Your Avazal preferences in four sections: drafting, availability, calendars and assistant. Pass timeZone to fill in availability when none is saved yet.",
    })
      .setPayload(Schema.Struct({ timeZone: Schema.optional(TimeZone) }))
      .addSuccess(Settings)
  )
  .add(
    rpc("settings", "update", {
      scope: "settings:write",
      risk: "inApp",
      askFirstWhen: "assistant",
      summary: "Change my settings",
      description:
        "Changes the sections you pass and returns every section. Nobody else is told. Changing assistant needs a person's approval, so an agent run asks first. No notification setting other than the two Slack DM choices changes here.",
    })
      .setPayload(SettingsPatch)
      .addSuccess(Settings)
  )
  .middleware(AgentAuthentication) {}
