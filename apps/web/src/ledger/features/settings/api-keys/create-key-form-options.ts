import { formOptions } from "@tanstack/react-form";
import type { AccessArea, AccessLevel } from "@/ledger/api/contract/access";
import { DEFAULT_ACCESS } from "@/ledger/features/settings/api-keys/access-options";

export const createKeyFormOptions = formOptions({
  defaultValues: {
    name: "",
    expiry: "90",
    access: DEFAULT_ACCESS as Record<AccessArea, AccessLevel>,
  },
});
