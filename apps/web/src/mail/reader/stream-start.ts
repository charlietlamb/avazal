export const streamStart = ({
  clientHeight,
  newestHeight,
  newestTop,
  scrollHeight,
}: {
  readonly clientHeight: number;
  readonly newestHeight: number;
  readonly newestTop: number;
  readonly scrollHeight: number;
}) => (newestHeight > clientHeight ? newestTop : scrollHeight - clientHeight);
