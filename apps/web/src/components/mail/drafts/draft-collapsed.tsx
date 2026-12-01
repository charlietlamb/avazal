import { Button } from "@avazal/ui/components/buttons/button";
import { cn } from "@avazal/ui/lib/utils";
import { SparkleIcon } from "@phosphor-icons/react";
import { COMPOSER_CARD } from "@/components/chat/composer/frame/composer-card-class";

export function DraftCollapsed({
  action,
  name,
  onDraft,
}: {
  readonly action: string;
  readonly name: string;
  readonly onDraft: () => void;
}) {
  return (
    <section
      aria-label="Draft"
      className={cn(COMPOSER_CARD, "h-11 flex-row items-center gap-2 px-3.5")}
      data-design="composer"
    >
      <p className="min-w-0 flex-1 truncate text-ink-subtle text-sm leading-5.25">
        Reply to {name}…
      </p>
      <Button
        className="gap-1.5 font-medium"
        onClick={onDraft}
        size="compact-sm"
        variant="quiet"
      >
        <SparkleIcon aria-hidden className="size-3 text-icon" weight="fill" />
        {action}
      </Button>
    </section>
  );
}
