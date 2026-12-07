import { useSuspenseQuery } from "@tanstack/react-query";
import { STOP_LABEL } from "@/ledger/features/inbox/inbox-tuning";
import { QUIETLY } from "@/ledger/features/settings/save/autosave-listeners";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import { useLedgerForm } from "@/ledger/hooks/form/use-ledger-form";
import {
  inboxKeys,
  inboxSettingsOptions,
  tuneMutation,
} from "@/ledger/queries/inbox-queries";

export function useInboxTune() {
  const { data: settings } = useSuspenseQuery(inboxSettingsOptions());
  const form = useLedgerForm({
    defaultValues: { sensitivity: settings.sensitivity, note: settings.note },
  });
  const tune = useSettingsSave({
    mutation: tuneMutation(),
    cache: {
      queryKey: inboxSettingsOptions().queryKey,
      apply: (current, input) => ({ ...current, ...input }),
      onRollback: (previous) => {
        form.setFieldValue("sensitivity", previous.sensitivity, QUIETLY);
        form.setFieldValue("note", previous.note, QUIETLY);
      },
    },
    refresh: [inboxKeys.all, inboxSettingsOptions().queryKey],
    saved: ({ sensitivity, note }) =>
      note === settings.note
        ? `Inbox set to ${STOP_LABEL[sensitivity]}`
        : "Inbox note saved",
    failed: "Couldn’t tune your Inbox",
  });
  const save = () => {
    const { sensitivity, note } = form.state.values;
    const trimmed = note.trim();
    if (sensitivity !== settings.sensitivity || trimmed !== settings.note) {
      tune.mutate({ sensitivity, note: trimmed });
    }
  };
  return { form, save, settings, saving: tune.isPending };
}
