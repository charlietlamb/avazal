import type { ObjectRef } from "@avazal/schema/refs/object-ref";
import {
  isPaneSummary,
  type ObjectSummary,
} from "@avazal/schema/refs/object-summary";
import { InlineRef } from "@avazal/ui/components/inline-ref/inline-ref";
import { Kbd } from "@avazal/ui/components/kbd";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@avazal/ui/components/overlays/tooltip";
import { TodoStatusIcon } from "@avazal/ui/components/todo-status/todo-status-icon";
import { NEVER_CHANGES } from "@avazal/ui/lib/state/external-store";
import { inlineRefClass } from "@avazal/ui/lib/text/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import { useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { createElement, type ReactNode, useSyncExternalStore } from "react";
import { ProviderMark } from "@/components/chat/sources/provider-mark";
import { browserTimeZone } from "@/lib/browser-time-zone";
import { isPlainClick } from "@/lib/input/plain-click";
import { objectKind, providerNoun } from "@/objects/object-kinds";
import { withPane } from "@/objects/object-pane-search";
import { refQuery } from "@/objects/ref-queries";
import { RunChip } from "@/objects/runs/run-chip";
import { chatSearchOf } from "@/objects/use-open-object-link";
import { useOpenObjectPane } from "@/objects/use-open-object-pane";
import { referenceStatus } from "@/tasks/todo-status";
import { useCardedLinks } from "@/viewables/viewable-card";
import { ViewableLink } from "@/viewables/viewable-link";
import { viewableOf } from "@/viewables/viewables";

function RefBody({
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
      <InlineRef.Label className={cn(loading && "skeleton-text")}>
        {label}
      </InlineRef.Label>
      {detail === null ? null : <InlineRef.Detail>{detail}</InlineRef.Detail>}
    </>
  );
}

const usePillDetail = (summary: ObjectSummary) => {
  const kind = objectKind(summary);
  return useSyncExternalStore(
    NEVER_CHANGES,
    () => kind.detail(summary, new Date(), browserTimeZone()),
    () =>
      summary._tag === "MailThread" || summary._tag === "CalendarEvent"
        ? null
        : kind.detail(summary, new Date(0), "UTC")
  );
};

function ResolvedPill({ summary }: { readonly summary: ObjectSummary }) {
  const openPane = useOpenObjectPane();
  const detail = usePillDetail(summary);
  if (summary._tag === "Run") {
    return <RunChip summary={summary} />;
  }
  const kind = objectKind(summary);
  const label = kind.label(summary);
  const status = referenceStatus(summary);
  const body = (
    <RefBody
      detail={detail}
      icon={
        status === null ? (
          <InlineRef.Icon>
            {createElement(kind.icon(summary), { weight: "bold" })}
          </InlineRef.Icon>
        ) : (
          <TodoStatusIcon label={status.label} status={status.group} />
        )
      }
      label={label}
    />
  );
  const viewable = viewableOf(summary);
  if (viewable !== null) {
    return (
      <ViewableLink
        className={inlineRefClass()}
        data-object={summary._tag}
        href={viewable.href}
        title={label}
      >
        {body}
      </ViewableLink>
    );
  }
  const search = chatSearchOf(summary);
  if (search !== null) {
    return (
      <Link
        className={inlineRefClass()}
        data-object={summary._tag}
        search={search}
        title={label}
        to="/w/chat"
      >
        {body}
      </Link>
    );
  }
  if (!isPaneSummary(summary)) {
    return (
      <a
        className={cn(inlineRefClass(), "group/source")}
        data-object={summary._tag}
        href={summary.url}
        rel="noreferrer"
        target="_blank"
        title={label}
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
            className={inlineRefClass()}
            data-object={summary._tag}
            onClick={(event) => {
              if (
                isPlainClick(event) &&
                openPane(summary.id, event.currentTarget)
              ) {
                event.preventDefault();
              }
            }}
            search={withPane(summary.id)}
            to="."
          />
        }
      >
        {body}
      </TooltipTrigger>
      <TooltipContent align="start" side="bottom">
        Open in new pane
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
    <InlineRef.Icon>
      <ProviderMark provider="slack" />
    </InlineRef.Icon>
  ) : null;

interface Unavailable {
  readonly icon: ReactNode;
  readonly label: string;
}

export function ObjectPill({
  fallbackIcon,
  objectRef,
  text,
  unavailable,
  url,
}: {
  readonly fallbackIcon: ReactNode;
  readonly objectRef: ObjectRef;
  readonly text: string | null;
  readonly unavailable?: Unavailable;
  readonly url: string;
}) {
  const query = useQuery(refQuery(url, objectRef));
  const carded = useCardedLinks();
  const viewable = query.data && carded ? viewableOf(query.data) : null;
  if (viewable !== null) {
    return text && text !== url ? text : viewable.title;
  }
  if (query.data) {
    return <ResolvedPill summary={query.data} />;
  }
  const label = text && text !== url ? text : providerNoun(objectRef);
  const icon = providerIcon(objectRef) ?? fallbackIcon;
  if (query.isPending) {
    return (
      <span aria-busy className={inlineRefClass()} data-object="loading">
        <RefBody detail={null} icon={icon} label={label} loading />
      </span>
    );
  }
  if (unavailable) {
    return (
      <span className={inlineRefClass()} data-object="unavailable">
        <RefBody detail={null} {...unavailable} />
      </span>
    );
  }
  return (
    <a
      className={cn(inlineRefClass(), "group/source")}
      data-object="external"
      href={url}
      rel="noreferrer"
      target="_blank"
      title={url}
    >
      <RefBody detail={null} icon={icon} label={label} />
    </a>
  );
}
