import { plural } from "@avazal/ui/lib/text/plural";
import { HashIcon, LockSimpleIcon } from "@phosphor-icons/react";
import type { ConnectionSource, Target } from "@/ledger/api/contract/source";
import type { ScopeItem } from "@/ledger/features/sources/scope-item";
import type { Editing } from "@/ledger/features/sources/target-tabs";
import { relativeDayLabel } from "@/ledger/lib/format-time";

export const TARGET_COPY = {
  slack: {
    title: "Choose channels",
    noun: "channels",
    unit: ["channel", "channels"],
    edit: "Edit channels",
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
  if (target.pushedAt !== undefined) {
    return `Pushed ${relativeDayLabel(target.pushedAt)}`;
  }
  return target.issues === undefined
    ? undefined
    : [target.key, plural(target.issues, "issue")].filter(Boolean).join(" · ");
};

export const SLACK_CONNECT = "Slack Connect";

const channelIcon = (target: Target) =>
  target.restricted && !target.shared ? LockSimpleIcon : HashIcon;

const slackMeta = (
  target: Target,
  via: Editing | undefined
): Pick<ScopeItem, "meta" | "pendingMeta"> => {
  if (via === "organization") {
    return (target.joined ?? target.recorded)
      ? { meta: "Joined" }
      : { pendingMeta: "Will join" };
  }
  const count =
    via === undefined && target.members !== undefined
      ? plural(target.members, "member")
      : undefined;
  const meta = [count, target.shared ? SLACK_CONNECT : undefined]
    .filter(Boolean)
    .join(" · ");
  return meta ? { meta } : {};
};

const targetItem = (
  kind: ConnectionSource["kind"],
  target: Target,
  via: Editing | undefined
): ScopeItem => {
  const base = { id: target.id, name: target.name, selected: target.recorded };
  if (kind === "slack") {
    return { ...base, icon: channelIcon(target), ...slackMeta(target, via) };
  }
  const meta = metaOf(target);
  return { ...base, ...(meta === undefined ? {} : { meta }) };
};

export const targetItems = (
  kind: ConnectionSource["kind"],
  targets: readonly Target[],
  via?: Editing
) => targets.map((target) => targetItem(kind, target, via));
