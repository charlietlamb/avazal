import type { TimeZone } from "@avazal/schema/calendar/scheduling";
import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat/messages/saved";
import {
  type NoticeKind,
  type NoticeSettings,
  noticeSettingsWith,
} from "@avazal/schema/chat/notices/notice-settings";
import type {
  AssistantPatch,
  Settings,
  SettingsPatch,
} from "@avazal/schema/public/settings";
import { Effect } from "effect";
import type { InternalClient } from "../internal-api";

const withSlackDm = (
  settings: NoticeSettings,
  kind: NoticeKind,
  choice: { readonly slackDm: boolean } | undefined
) =>
  choice === undefined
    ? settings
    : noticeSettingsWith(settings, kind, "slackDm", choice.slackDm);

const preferencesPatch = (
  current: ChatPreferences,
  { notices, ...rest }: AssistantPatch
): ChatPreferencesPatch =>
  notices === undefined
    ? rest
    : {
        ...rest,
        notices: withSlackDm(
          withSlackDm(current.notices, "urgent", notices.urgent),
          "agent",
          notices.agent
        ),
      };

const assistantOf = (preferences: ChatPreferences): Settings["assistant"] => ({
  reactionSignals: preferences.reactionSignals,
  defaultAgent: preferences.defaultAgent,
  notices: {
    urgent: { slackDm: preferences.notices.urgent.slackDm },
    agent: { slackDm: preferences.notices.agent.slackDm },
  },
});

export const readSettings = (
  api: InternalClient,
  timeZone: TimeZone | undefined
): Effect.Effect<Settings, unknown> =>
  Effect.all({
    drafting: Effect.orElseSucceed(api.drafts.settings(), () => null),
    availability: Effect.orElseSucceed(
      api.scheduling.preferences({ urlParams: { timeZone } }),
      () => null
    ),
    calendars: Effect.map(
      Effect.orElseSucceed(api.calendar.listCalendars(), () => []),
      (calendars) => ({
        shown: calendars
          .filter((calendar) => calendar.selected)
          .map((calendar) => calendar.id),
      })
    ),
    assistant: Effect.map(api.chatSaved.preferences(), assistantOf),
  });

const applying = <A>(
  value: A | undefined,
  apply: (value: A) => Effect.Effect<unknown, unknown>
) => (value === undefined ? Effect.void : apply(value));

export const writeSettings = (api: InternalClient, patch: SettingsPatch) =>
  Effect.all(
    [
      applying(patch.drafting, (payload) =>
        api.drafts.updateSettings({ payload })
      ),
      applying(patch.availability, (payload) =>
        api.scheduling.updatePreferences({ payload })
      ),
      applying(patch.calendars, ({ shown }) =>
        api.calendar.selectCalendars({ payload: { calendarIds: shown } })
      ),
      applying(patch.assistant, (assistant) =>
        Effect.flatMap(api.chatSaved.preferences(), (current) =>
          api.chatSaved.setPreferences({
            payload: preferencesPatch(current, assistant),
          })
        )
      ),
    ],
    { discard: true }
  );
