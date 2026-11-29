import { apiKeyOf } from "@avazal/schema/agents/connections/providers";
import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { HarnessId } from "@avazal/schema/agents/runs/harness";
import { ArrowSquareOutIcon } from "@phosphor-icons/react";

export function KeyHint({
  harness,
  mismatch,
}: {
  readonly harness: HarnessId;
  readonly mismatch: boolean;
}) {
  const key = apiKeyOf(harness);
  const { name } = HARNESS_INFO[harness];
  if (key === null) {
    return null;
  }
  if (mismatch) {
    return (
      <span className="text-destructive">
        {name} keys start with {key.prefixes.join(" or ")}
      </span>
    );
  }
  return (
    <a
      className="inline-flex items-center gap-1 hover:text-ink"
      href={key.help}
      rel="noopener noreferrer"
      target="_blank"
    >
      Where to find a {name} key
      <ArrowSquareOutIcon aria-hidden="true" className="size-3" />
    </a>
  );
}
