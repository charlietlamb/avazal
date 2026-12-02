import { Button } from "@avazal/ui/components/buttons/button";
import { ENTER_MOTION } from "@avazal/ui/lib/motion";
import { buttonVariants } from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import { CheckCircleIcon } from "@phosphor-icons/react";
import type { Ref } from "react";
import { ArrowOutIcon } from "@/components/chat/chat-icons";

export function ChangeRequestSent({
  onNew,
  prompt,
  ref,
  sessionUrl,
}: {
  readonly onNew: () => void;
  readonly prompt: string;
  readonly ref: Ref<HTMLAnchorElement>;
  readonly sessionUrl: string;
}) {
  return (
    <section
      aria-live="polite"
      className={cn("flex flex-col gap-3 px-3.5 pt-3.5 pb-3.5", ENTER_MOTION)}
    >
      <h2 className="flex h-5 items-center gap-2 font-medium text-ink text-label">
        <CheckCircleIcon className="size-4 shrink-0 text-success" />
        Request sent
      </h2>
      <div className="flex flex-col gap-1 pl-6">
        <p className="line-clamp-3 whitespace-pre-line text-ink-body text-label">
          {prompt}
        </p>
        <p className="text-ink-muted text-xs leading-4">
          An agent is working on it. The pull request opens on GitHub when it’s
          ready.
        </p>
      </div>
      <div className="flex items-center gap-2 pt-0.5 pl-6">
        <a
          className={cn(
            buttonVariants({ variant: "line", size: "mail" }),
            "gap-1.5"
          )}
          href={sessionUrl}
          ref={ref}
          rel="noreferrer"
          target="_blank"
        >
          View progress
          <ArrowOutIcon className="size-2.5" />
        </a>
        <Button onClick={onNew} size="mail" type="button" variant="quiet">
          New request
        </Button>
      </div>
    </section>
  );
}
