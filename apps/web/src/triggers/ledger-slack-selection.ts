import { MAX_SELECTED } from "@avazal/triggers/schema/selection";

export const canToggleLedgerChannel = (
  picked: readonly string[],
  id: string
) => (picked.includes(id) ? picked.length > 1 : picked.length < MAX_SELECTED);
