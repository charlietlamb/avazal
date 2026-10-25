import { FileOutlineIcon } from "@/components/chat/surfaces/surface-icons";

export function SurfaceEmpty({
  description,
  title,
}: {
  readonly description: string;
  readonly title: string;
}) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-1 pb-6">
      <FileOutlineIcon className="size-4.5 text-ink-faint" />
      <p className="pt-1 font-medium text-ink-body text-label">{title}</p>
      <p className="w-80 max-w-full text-center text-ink-faint text-xs">
        {description}
      </p>
    </div>
  );
}
