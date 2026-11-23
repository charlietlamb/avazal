export const messageSearchLocalState = ({
  failed,
  importable,
  importing,
}: {
  readonly failed: boolean;
  readonly importable: boolean;
  readonly importing: boolean;
}) => {
  if (!failed || (importable && importing)) {
    return "loading";
  }
  return "remote";
};
