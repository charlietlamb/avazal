export const gapsNote = (gaps: number) => {
  if (gaps === 0) {
    return null;
  }
  return `${gaps} ${gaps === 1 ? "gap" : "gaps"} to fill`;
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
