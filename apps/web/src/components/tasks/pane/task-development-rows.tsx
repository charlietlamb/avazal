import type {
  WorkDevelopment,
  WorkPull,
} from "@avazal/schema/tasks/work-development";
import { cn } from "@avazal/ui/lib/utils";
import {
  GitBranchIcon,
  GitMergeIcon,
  GitPullRequestIcon,
  type Icon,
} from "@phosphor-icons/react";

const ROW = "flex min-h-8 min-w-0 items-center gap-2 text-label";
const META = "shrink-0 text-ink-muted text-xs";

function LinkRow({
  href,
  icon: Glyph,
  label,
  merged,
  meta,
}: {
  readonly href: string;
  readonly icon: Icon;
  readonly label: string;
  readonly merged: boolean;
  readonly meta: string;
}) {
  return (
    <div className={ROW}>
      <Glyph
        aria-hidden
        className={cn(
          "size-3.5 shrink-0",
          merged ? "text-brand-text" : "text-ink-muted"
        )}
      />
      <a
        className="min-w-0 truncate text-ink-body transition-colors duration-100 hover:text-ink"
        href={href}
        rel="noreferrer"
        target="_blank"
      >
        {label}
      </a>
      <span className="min-w-0 flex-1 truncate text-ink-muted text-xs">
        {meta}
      </span>
    </div>
  );
}

const pullMeta = (pull: WorkPull) =>
  pull.state === "merged" ? `Merged · ${pull.base}` : `into ${pull.base}`;

export function DevelopmentLink({
  development,
}: {
  readonly development: WorkDevelopment;
}) {
  const pull =
    development.pulls.find(({ id }) => id === development.selectedPullId) ??
    development.pulls[0];
  if (development.kind === "pull" && pull) {
    const merged = pull.state === "merged";
    return (
      <LinkRow
        href={development.url}
        icon={merged ? GitMergeIcon : GitPullRequestIcon}
        label={`#${pull.number}`}
        merged={merged}
        meta={`${development.repository} · ${pullMeta(pull)}`}
      />
    );
  }
  return (
    <LinkRow
      href={development.url}
      icon={GitBranchIcon}
      label={development.branch}
      merged={false}
      meta={development.repository}
    />
  );
}

export function SelectedPull({
  development,
}: {
  readonly development: WorkDevelopment;
}) {
  const pull = development.pulls.find(
    ({ id }) => id === development.selectedPullId
  );
  if (development.kind !== "branch" || !pull || development.selectionDisputed) {
    return null;
  }
  const merged = pull.state === "merged";
  return (
    <div className="pl-5.5">
      <LinkRow
        href={pull.url}
        icon={merged ? GitMergeIcon : GitPullRequestIcon}
        label={`#${pull.number}`}
        merged={merged}
        meta={pullMeta(pull)}
      />
    </div>
  );
}

export function PullChoices({
  disabled,
  onChoose,
  pulls,
}: {
  readonly disabled: boolean;
  readonly onChoose: (pull: WorkPull) => void;
  readonly pulls: readonly WorkPull[];
}) {
  return (
    <fieldset
      aria-label="Choose a pull request to watch"
      className="flex flex-col pl-5.5"
    >
      {pulls.map((pull) => (
        <button
          aria-label={`Watch #${pull.number} into ${pull.base}`}
          className={cn(
            ROW,
            "-mx-1.5 rounded-sm px-1.5 text-left hover:bg-alpha-4 disabled:opacity-50"
          )}
          disabled={disabled}
          key={pull.id}
          onClick={() => onChoose(pull)}
          type="button"
        >
          <span className="size-3 shrink-0 rounded-full border border-ink-faint" />
          <span className="text-ink-body">#{pull.number}</span>
          <span className="min-w-0 flex-1 truncate text-ink-muted text-xs">
            {pull.head}
          </span>
          <span className={META}>into {pull.base}</span>
        </button>
      ))}
    </fieldset>
  );
}
