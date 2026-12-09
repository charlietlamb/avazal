const format = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

export function WindowLabel({
  window,
}: {
  readonly window: { readonly start: Date; readonly end: Date };
}) {
  return (
    <span className="text-ink-muted text-label">
      {format.formatRange(window.start, new Date(window.end.getTime() - 1))}{" "}
      (UTC)
    </span>
  );
}
