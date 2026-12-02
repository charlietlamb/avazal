import { IconButton } from "@avazal/ui/components/buttons/icon-button";
import { GithubLogoIcon, XIcon } from "@phosphor-icons/react";
import { CARD } from "@/components/triggers/trigger-card";
import { useSessionUser } from "@/lib/auth/auth-session-actions";
import { useStoredValue } from "@/lib/storage/use-stored-value";
import type { PromptValue } from "@/prompt/prompt-dom";

const EXAMPLE =
  "When a PR merges into main, link it to its matching Todo item.";

export function ComposeExamples({
  onDismiss,
  onPick,
}: {
  readonly onDismiss: () => void;
  readonly onPick: (value: PromptValue) => void;
}) {
  const owner = useSessionUser()?.id;
  const { value, store } = useStoredValue(
    `trigger-example:github-pr-merged:${owner ?? ""}`,
    null
  );
  if (owner === undefined || value === "dismissed") {
    return null;
  }
  return (
    <section className="flex flex-col gap-2.5 pt-7">
      <h3 className="px-0.5 text-ink-body text-xs">Start from an example</h3>
      <div className={CARD} data-design="compose-examples">
        <div className="flex h-12 items-center gap-1 pr-2">
          <button
            className="flex h-full min-w-0 flex-1 items-center gap-2.5 px-3.5 text-left outline-none hover:bg-alpha-4 focus-visible:bg-alpha-4"
            onClick={() => onPick({ refs: [], text: EXAMPLE })}
            type="button"
          >
            <GithubLogoIcon className="size-3.5 shrink-0 text-icon" />
            <span className="truncate text-ink-body text-label">{EXAMPLE}</span>
          </button>
          <IconButton
            aria-label="Dismiss GitHub example"
            onClick={() => {
              onDismiss();
              store("dismissed");
            }}
          >
            <XIcon />
          </IconButton>
        </div>
      </div>
    </section>
  );
}
