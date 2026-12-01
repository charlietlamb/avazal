export const gapsNote = (gaps: number, stale: boolean) => {
  if (gaps === 0) {
    return null;
  }
  const count = `${gaps} ${gaps === 1 ? "gap" : "gaps"}`;
  return stale ? `${count} to fill` : `${count} left · Tab`;
};

export const draftNote = ({
  discardFailed,
  keepFailed,
  reason,
  regenerationFailed,
}: {
  readonly discardFailed: boolean;
  readonly keepFailed: boolean;
  readonly reason: string | null;
  readonly regenerationFailed: boolean;
}) => {
  if (keepFailed) {
    return "Couldn't keep this draft.";
  }
  if (discardFailed) {
    return "Couldn't discard. Try again.";
  }
  if (reason === null && regenerationFailed) {
    return "Couldn't regenerate. Your draft is unchanged.";
  }
  return reason;
};
