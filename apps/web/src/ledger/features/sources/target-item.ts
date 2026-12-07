import { plural } from "@avazal/ui/lib/text/plural";
import type { ConnectionSource, Target } from "@/ledger/api/contract/source";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import { relativeDayLabel } from "@/ledger/lib/format-time";

export const TARGET_COPY = {
  slack: {
    title: "Choose channels",
    noun: "channels",
    unit: ["channel", "channels"],
    edit: "Edit your channels",
  },
  github: {
    title: "Record from GitHub",
    noun: "repositories",
    unit: ["repository", "repositories"],
    edit: "Edit repositories",
  },
  linear: {
    title: "Choose teams",
    noun: "teams",
    unit: ["team", "teams"],
    edit: "Edit teams",
  },
  gmail: {
    title: "Choose labels",
    noun: "labels",
    unit: ["label", "labels"],
    edit: "Edit labels",
  },
} as const;

const metaOf = (target: Target) => {
  if (target.members !== undefined) {
    return [
      plural(target.members, "member"),
      target.restricted ? "Members only" : undefined,
    ]
      .filter(Boolean)
      .join(" · ");
  }
  if (target.restricted) {
    return "Members only";
  }
  if (target.pushedAt !== undefined) {
    return `Pushed ${relativeDayLabel(target.pushedAt)}`;
  }
  return target.issues === undefined
    ? undefined
    : [target.key, plural(target.issues, "issue")].filter(Boolean).join(" · ");
};

const targetItem = (
  kind: ConnectionSource["kind"],
  target: Target
): ScopeItem => {
  const meta = metaOf(target);
  return {
    id: target.id,
    name: target.name,
    selected: target.recorded,
    ...(kind === "slack" ? { glyph: "#" } : {}),
    ...(meta === undefined ? {} : { meta }),
  };
};

export const targetItems = (
  kind: ConnectionSource["kind"],
  targets: readonly Target[]
) => targets.map((target) => targetItem(kind, target));
