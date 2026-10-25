export function PrefPageTitle({
  description,
  title,
}: {
  readonly description?: string;
  readonly title: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="flex items-baseline gap-2.5">
        <h3 className="font-semibold text-ink text-title">{title}</h3>
        <span className="text-2xs text-ink-subtle">Only in Avazal</span>
      </div>
      {description === undefined ? null : (
        <p className="text-ink-muted text-label">{description}</p>
      )}
    </div>
  );
}
