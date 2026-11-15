import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import {
  isPaneSummary,
  type ObjectSummary,
} from "@avazal/schema/refs/object-summary";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { Pill } from "@avazal/ui/components/pill/pill";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { objectKind, providerNoun } from "@/objects/object-kinds";
import { withPane } from "@/objects/object-pane-search";
import { OBJECT_PILL } from "@/objects/pill-class";
import { refQuery } from "@/objects/ref-queries";
import { RunChip } from "@/objects/runs/run-chip";
import { chatSearchOf } from "@/objects/use-open-object-link";

function PillBody({
  detail,
  icon,
  label,
  loading = false,
}: {
  readonly detail: string | null;
  readonly icon: ReactNode;
  readonly label: string;
  readonly loading?: boolean;
}) {
  return (
    <>
      {icon}
      <Pill.Label className={cn(loading && "skeleton-text")}>
        {label}
      </Pill.Label>
      {detail === null ? null : <Pill.Detail>{detail}</Pill.Detail>}
    </>
  );
}

function ResolvedPill({ summary }: { readonly summary: ObjectSummary }) {
  if (summary._tag === "Run") {
    return <RunChip summary={summary} />;
  }
  const kind = objectKind(summary);
  const Icon = kind.icon(summary);
  const body = (
    <PillBody
      detail={kind.detail(summary, new Date(), browserTimeZone())}
      icon={<Pill.Icon render={<Icon weight="bold" />} />}
      label={kind.label(summary)}
    />
  );
  const search = chatSearchOf(summary);
  if (search !== null) {
    return (
      <Link
        className={OBJECT_PILL}
        data-object={summary._tag}
        search={search}
        title={kind.label(summary)}
        to="/chat"
      >
        {body}
      </Link>
    );
  }
  if (!isPaneSummary(summary)) {
    return (
      <a
        className={cn(OBJECT_PILL, "group/source")}
        data-object={summary._tag}
        href={summary.url}
        rel="noreferrer"
        target="_blank"
        title={kind.label(summary)}
      >
        {body}
      </a>
    );
  }
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            className={OBJECT_PILL}
            data-object={summary._tag}
            search={withPane(summary.id)}
            to="."
          />
        }
      >
        {body}
      </TooltipTrigger>
      <TooltipContent align="start" side="bottom">
        Open in side pane
        <Kbd>↵</Kbd>
      </TooltipContent>
    </Tooltip>
  );
}

const providerIcon = (ref: ObjectRef) =>
  ref._tag === "ChatRef" ||
  ref._tag === "ChatList" ||
  ref._tag === "ChatMember" ||
  (ref._tag === "RemoteFile" && ref.provider === "slack") ? (
    <Pill.Icon render={<ProviderMark provider="slack" />} />
  ) : null;

export function ObjectPill({
  fallbackIcon,
  objectRef,
  text,
  url,
}: {
  readonly fallbackIcon: ReactNode;
  readonly objectRef: ObjectRef;
  readonly text: string | null;
  readonly url: string;
}) {
  const query = useQuery(refQuery(url, objectRef));
  if (query.data) {
    return <ResolvedPill summary={query.data} />;
  }
  const label = text && text !== url ? text : providerNoun(objectRef);
  const icon = providerIcon(objectRef) ?? fallbackIcon;
  if (query.isPending) {
    return (
      <span aria-busy className={OBJECT_PILL} data-object="loading">
        <PillBody detail={null} icon={icon} label={label} loading />
      </span>
    );
  }
  return (
    <a
      className={cn(OBJECT_PILL, "group/source")}
      data-object="external"
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <PillBody detail={null} icon={icon} label={label} />
    </a>
  );
}
