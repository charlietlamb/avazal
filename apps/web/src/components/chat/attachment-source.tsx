export const ATTACHMENT_CARD =
  "flex w-120 max-w-full flex-col gap-0.5 rounded-md px-3 py-2.5 ring-1 ring-border ring-inset";

export function AttachmentSource({
  iconUrl,
  label,
}: {
  readonly iconUrl: string | null;
  readonly label: string;
}) {
  return (
    <span className="flex items-center gap-1.5 text-ink-faint text-xs">
      {iconUrl === null ? (
        <span className="size-3 shrink-0 rounded-xs bg-chip" />
      ) : (
        <img
          alt=""
          className="size-3 shrink-0 rounded-xs"
          height={12}
          src={iconUrl}
          width={12}
        />
      )}
      {label}
    </span>
  );
}
