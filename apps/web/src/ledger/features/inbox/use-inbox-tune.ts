import { useSuspenseQuery } from "@tanstack/react-query";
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
      form.setFieldValue("note", previous.note, QUIETLY);
      form.setFieldValue("slackDms", previous.slackDms, QUIETLY);
    },
  };
  const refresh = [inboxKeys.all, inboxSettingsOptions().queryKey];
  const tune = useSettingsSave({
    mutation: tuneMutation(),
    cache,
    refresh,
    saved: "Inbox note saved",
    failed: "Couldn’t tune your Inbox",
  });
  const dms = useSettingsSave({
    mutation: tuneMutation(),
    cache,
    refresh,
    saved: ({ slackDms }) => (slackDms ? "Slack DMs on" : "Slack DMs off"),
    failed: "Couldn’t change Slack DMs",
  });
  const save = () => {
    const note = form.state.values.note.trim();
    if (note !== settings.note) {
      tune.mutate({ sensitivity: settings.sensitivity, note });
    }
  };
  const toggleDms = (slackDms: boolean) =>
    dms.mutate({
      sensitivity: settings.sensitivity,
      note: form.state.values.note.trim(),
      slackDms,
    });
  return {
    form,
    save,
    toggleDms,
    settings,
    saving: tune.isPending || dms.isPending,
  };
}
