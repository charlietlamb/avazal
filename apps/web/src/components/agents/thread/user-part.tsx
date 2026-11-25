import { HARNESS_INFO } from "@avazal/schema/agents/runs/catalog";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { UserPart as User } from "@avazal/schema/agents/runs/transcript";
import { sourceLabel } from "@/agents/agent-labels";
import { viaLabel } from "@/agents/run-format";
import type { UserRole } from "@/agents/thread-roles";
import { UserImages } from "@/components/agents/thread/user-images";

const captionOf = (part: User, role: UserRole, run: RunView) => {
  if (role === "prompt") {
    return sourceLabel(run.source);
  }
  const via = viaLabel(part.via, HARNESS_INFO[run.harness].name);
  return via === null ? null : `${part.by} · ${via}`;
};

export function UserPart({
  part,
  role,
  run,
}: {
  readonly part: User;
  readonly role: UserRole;
  readonly run: RunView;
}) {
  const agent = HARNESS_INFO[run.harness].name;
  if (role === "queued") {
    const via = viaLabel(part.via, agent);
    return (
      <p className="flex gap-2 text-ink-faint text-xs leading-4.5">
        <span className="shrink-0">Queued for {agent}</span>
        <span className="min-w-0 truncate text-ink-muted">{part.text}</span>
        <span className="shrink-0">
          · {part.by}
          {via === null ? "" : `, ${via}`}
        </span>
      </p>
    );
  }
  const caption = captionOf(part, role, run);
  return (
    <div className="flex flex-col items-end gap-1">
      {part.images.length === 0 ? null : <UserImages images={part.images} />}
      <p className="max-w-120 whitespace-pre-wrap break-words rounded-[10px] bg-chip px-3.5 py-2.5 text-ink-body text-message leading-5">
        {part.text}
      </p>
      {caption === null ? null : (
        <p className="text-2xs text-ink-faint">{caption}</p>
      )}
    </div>
  );
}
