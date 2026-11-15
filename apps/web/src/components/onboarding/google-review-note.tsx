import { cn } from "@avazal/ui/lib/utils";

export function GoogleReviewNote({
  className,
}: {
  readonly className?: string;
}) {
  return (
    <p className={cn("text-ink-faint text-xs leading-4.5", className)}>
      Google shows a warning while Avazal is in review. Choose Advanced, then Go
      to avazal.com, and tick every box.
    </p>
  );
}
