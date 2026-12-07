const omittedLabel = (count: number) =>
  `${count} earlier ${count === 1 ? "event" : "events"} not shown`;

export function TimelineOmitted({ count }: { readonly count: number }) {
  return (
    <li className="flex">
      <div className="w-21 shrink-0 max-sm:hidden" />
      <div aria-hidden className="flex w-5 shrink-0 justify-center">
        <div className="w-px bg-line-strong" />
      </div>
      <p className="min-w-0 pt-1.5 pb-4 pl-3.5 text-ink-muted text-sm/5">
        {omittedLabel(count)}
      </p>
    </li>
  );
}
