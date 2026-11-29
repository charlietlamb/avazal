import type {
  ChatPreferences,
  ChatPreferencesPatch,
} from "@avazal/schema/chat/messages/saved";
import {
  type NoticeKind,
  type NoticeSettings,
  noticeSettingsWith,
} from "@avazal/schema/chat/notices/notice-settings";
import type { SettingsUpdateInput } from "@avazal/schema/public/assistant";
import { Effect } from "effect";
import { delegate } from "../../delegate";

const withSlackDm = (
  settings: NoticeSettings,
  kind: NoticeKind,
  choice: { readonly slackDm: boolean } | undefined
) =>
  choice === undefined
    ? settings
    : noticeSettingsWith(settings, kind, "slackDm", choice.slackDm);

export const settingsPatch = (
  current: ChatPreferences,
  { notices, ...rest }: SettingsUpdateInput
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

export const settingsUpdate = (input: SettingsUpdateInput) =>
  delegate((api) =>
    Effect.gen(function* () {
      const current = yield* api.chatSaved.preferences();
      yield* api.chatSaved.setPreferences({
        payload: settingsPatch(current, input),
      });
      return {};
    })
  ).pipe(Effect.withSpan("PublicAssistant.settings_update"));
