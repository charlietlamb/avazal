import { useSuspenseQuery } from "@tanstack/react-query";
import { STOP_LABEL } from "@/ledger/features/inbox/inbox-tuning";
import { QUIETLY } from "@/ledger/features/settings/save/autosave-listeners";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import {
  type InboxSettings,
  type InboxTune,
  inboxKeys,
  inboxSettingsOptions,
  tuneMutation,
} from "@/ledger/queries/inbox-queries";

export function useInboxTune() {
  const { data: settings } = useSuspenseQuery(inboxSettingsOptions());
  const form = useLedgerForm({
    defaultValues: {
      sensitivity: settings.sensitivity,
      note: settings.note,
      slackDms: settings.slackDms,
    },
  });
  const cache = {
    queryKey: inboxSettingsOptions().queryKey,
    apply: (current: InboxSettings, input: InboxTune) => ({
      ...current,
      ...input,
      slackDms: input.slackDms ?? current.slackDms,
    }),
    onRollback: (previous: InboxSettings) => {
      form.setFieldValue("sensitivity", previous.sensitivity, QUIETLY);
      form.setFieldValue("note", previous.note, QUIETLY);
      form.setFieldValue("slackDms", previous.slackDms, QUIETLY);
    },
  };
  const tune = useSettingsSave({
    mutation: tuneMutation(),
    cache,
    refresh: [inboxKeys.all, inboxSettingsOptions().queryKey],
    saved: ({ sensitivity, note }) =>
      note === settings.note
        ? `Inbox set to ${STOP_LABEL[sensitivity]}`
        : "Inbox note saved",
    failed: "Couldn’t tune your Inbox",
  });
  const dms = useSettingsSave({
    mutation: tuneMutation(),
    cache,
    refresh: [inboxSettingsOptions().queryKey],
    saved: ({ slackDms }) => (slackDms ? "Slack DMs on" : "Slack DMs off"),
    failed: "Couldn’t change Slack DMs",
  });
  const save = () => {
    const { sensitivity, note } = form.state.values;
    const trimmed = note.trim();
    if (sensitivity !== settings.sensitivity || trimmed !== settings.note) {
      tune.mutate({ sensitivity, note: trimmed });
    }
  };
  const toggleDms = (slackDms: boolean) =>
    dms.mutate({
      sensitivity: settings.sensitivity,
      note: settings.note,
      slackDms,
    });
  return { form, save, toggleDms, settings, saving: tune.isPending };
}
