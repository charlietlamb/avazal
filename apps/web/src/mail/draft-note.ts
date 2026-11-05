export const draftNote = ({
  discardFailed,
  reason,
  regenerationFailed,
}: {
  readonly discardFailed: boolean;
  readonly reason: string | null;
  readonly regenerationFailed: boolean;
}) => {
  if (discardFailed) {
    return "Couldn't discard. Try again.";
  }
  if (reason === null && regenerationFailed) {
    return "Couldn't regenerate. Your draft is unchanged.";
  }
  return reason;
};
