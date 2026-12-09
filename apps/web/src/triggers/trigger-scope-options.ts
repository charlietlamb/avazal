import type { TriggerScope } from "@avazal/schema/ambient/triggers/trigger";
import { LEDGER_SCOPE_LABEL } from "@/triggers/trigger-list";

export const triggerScopeOptions = ({
  admin,
  readOnly,
}: {
  readonly admin: boolean;
  readonly readOnly: boolean;
}) => {
  const locked = !(admin || readOnly);
  return (["personal", "team"] as const satisfies readonly TriggerScope[]).map(
    (value) => ({
      detail: value === "team" && locked ? "Admins only" : undefined,
      disabled: value === "team" && locked,
      label: LEDGER_SCOPE_LABEL[value],
      value,
    })
  );
};
