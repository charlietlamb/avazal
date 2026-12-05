import { useSuspenseQuery } from "@tanstack/react-query";
import type { Passkey } from "@/ledger/api/contract/auth";
import { useSettingsSave } from "@/ledger/features/settings/save/use-settings-save";
import {
  addPasskeyMutation,
  deletePasskeyMutation,
  passkeysOptions,
} from "@/ledger/queries/auth-queries";

export interface Passkeys {
  readonly add: () => void;
  readonly adding: boolean;
  readonly items: readonly Passkey[];
  readonly remove: (id: string) => void;
}

export function usePasskeys(): Passkeys {
  const { data } = useSuspenseQuery(passkeysOptions());
  const queryKey = passkeysOptions().queryKey;
  const add = useSettingsSave({
    mutation: addPasskeyMutation(),
    refresh: [queryKey],
    saved: "Passkey added",
    failed: "Couldn’t add passkey",
  });
  const remove = useSettingsSave({
    mutation: deletePasskeyMutation(),
    cache: {
      queryKey,
      apply: (passkeys, id) => passkeys.filter((passkey) => passkey.id !== id),
    },
    refresh: [queryKey],
    saved: "Passkey removed",
    failed: "Couldn’t remove passkey",
  });

  return {
    items: data,
    add: () => add.mutate(),
    adding: add.isPending,
    remove: remove.mutate,
  };
}
