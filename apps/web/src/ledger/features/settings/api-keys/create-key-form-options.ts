import { formOptions } from "@tanstack/react-form";
import { DEFAULT_SCOPES } from "@/ledger/features/settings/api-keys/scope-options";

export const createKeyFormOptions = formOptions({
  defaultValues: {
    name: "",
    expiry: "90",
    scopes: DEFAULT_SCOPES,
  },
});
