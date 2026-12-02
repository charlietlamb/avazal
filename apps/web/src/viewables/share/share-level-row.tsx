import type { ViewableLevel } from "@avazal/schema/refs/viewable-share";
import { cn } from "@avazal/ui/lib/utils";
import {
  CheckIcon,
  GlobeIcon,
  type Icon,
  LockSimpleIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react";

const LEVELS: Readonly<
  Record<
    ViewableLevel,
    {
      readonly hint: string;
      readonly icon: Icon;
      readonly title: (workspaceName: string | null) => string;
    }
  >
> = {
  private: {
    hint: "Only you can open it",
    icon: LockSimpleIcon,
    title: () => "Just me",
  },
  org: {
    hint: "Anyone in the workspace",
    icon: UsersThreeIcon,
    title: (workspaceName) => workspaceName ?? "Workspace",
  },
  public: {
    hint: "View only, no sign-in",
    icon: GlobeIcon,
    title: () => "Anyone with the link",
  },
};

export function ShareLevelRow({
  active,
  disabled,
  level,
  onSelect,
  workspaceName,
}: {
  readonly active: boolean;
  readonly disabled: boolean;
  readonly level: ViewableLevel;
  readonly onSelect: () => void;
  readonly workspaceName: string | null;
}) {
  const { hint, icon: LevelIcon, title } = LEVELS[level];
  return (
    <button
      aria-pressed={active}
      className={cn(
        "flex h-11 w-full items-center gap-2.25 rounded-control px-2 text-left outline-none transition-colors duration-fast hover:bg-menu-selected focus-visible:bg-menu-selected disabled:pointer-events-none",
        active && "bg-menu-selected"
      )}
      data-share-level={level}
      disabled={disabled}
      onClick={onSelect}
      type="button"
    >
      <LevelIcon aria-hidden="true" className="size-3.5 shrink-0 text-icon" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-ink-menu text-label leading-5">
          {title(workspaceName)}
        </span>
        <span className="truncate text-ink-faint text-xs leading-4">
          {hint}
        </span>
      </span>
      <CheckIcon
        aria-hidden="true"
        className={cn("size-3.5 shrink-0 text-ink", !active && "invisible")}
        weight="bold"
      />
    </button>
  );
}
