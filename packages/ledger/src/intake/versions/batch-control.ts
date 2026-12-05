const BATCH_CONTROL_PREFIX = "avazal.batch.";

export const isBatchControl = (type: string) =>
  type.startsWith(BATCH_CONTROL_PREFIX);

export const batchControlType = (action: "quarantined" | "reactivated") =>
  `${BATCH_CONTROL_PREFIX}${action}`;
