export function LightboxCount({
  index,
  total,
}: {
  readonly index: number;
  readonly total: number;
}) {
  if (total < 2) {
    return null;
  }
  return (
    <span className="shrink-0 px-1.5 text-media-ink/60 text-xs tabular-nums">
      {index + 1} of {total}
    </span>
  );
}
