import { LEDGER_SCOPE_LABEL, LEDGER_SCOPES } from "@/triggers/trigger-list";

export const triggerScopeOptions = ({
  admin,
  readOnly,
}: {
  readonly admin: boolean;
  readonly readOnly: boolean;
}) => {
  const locked = !(admin || readOnly);
  return LEDGER_SCOPES.map((value) => ({
    detail: value === "team" && locked ? "Admins only" : undefined,
    disabled: value === "team" && locked,
    label: LEDGER_SCOPE_LABEL[value],
    value,
  }));
};
