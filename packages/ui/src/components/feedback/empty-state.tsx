import { EmptyStateArt } from "@avazal/ui/components/feedback/empty-state-art";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import { type ComponentProps, createContext, type ReactNode, use } from "react";

interface Look {
  readonly actions?: string;
  readonly content?: string;
  readonly description: string;
  readonly descriptionTag: "p" | "span";
  readonly frame?: string;
  readonly icon: string;
  readonly root: string;
  readonly title: string;
  readonly titleTag: "h2" | "p" | "span";
}

const PANE_MESSAGE =
  "flex w-100 max-w-full flex-col items-center gap-1.5 text-center";
const PANE_TITLE = "text-balance font-semibold text-ink text-title leading-5";
const PANE_DESCRIPTION =
  "whitespace-pre-line text-pretty text-ink-faint text-label leading-4.5";

const LOOKS = {
  boxed: {
    root: "flex flex-col items-center gap-3 rounded-lg border border-border border-dashed px-6 py-10 text-center",
    icon: "contents",
    content: "flex flex-col items-center gap-1",
    title: "font-medium text-ink text-label leading-5",
    titleTag: "p",
    description: "max-w-xs text-pretty text-ink-muted text-xs leading-4",
    descriptionTag: "p",
  },
  pane: {
    root: PANE_MESSAGE,
    icon: "contents",
    title: PANE_TITLE,
    titleTag: "h2",
    description: PANE_DESCRIPTION,
    descriptionTag: "p",
  },
  list: {
    root: "flex flex-1 flex-col items-center justify-center gap-1.5 px-6 pt-16 pb-24",
    icon: "contents [&>svg]:size-4.5 [&>svg]:text-ink-faint",
    content: PANE_MESSAGE,
    title: PANE_TITLE,
    titleTag: "h2",
    description: PANE_DESCRIPTION,
    descriptionTag: "p",
  },
  surface: {
    root: "flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 px-6 pb-6 text-center",
    icon: "contents [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-ink-faint",
    title: PANE_TITLE,
    titleTag: "h2",
    description: `max-w-100 ${PANE_DESCRIPTION}`,
    descriptionTag: "p",
    actions: "pt-2.5",
  },
  art: {
    root: "flex min-h-0 flex-1 flex-col items-center justify-center gap-1.5 px-6 pb-6 text-center",
    icon: "contents",
    title: "text-balance pt-2 font-medium text-ink-body text-label leading-5",
    titleTag: "h2",
    description: "max-w-100 text-pretty text-ink-faint text-xs leading-4",
    descriptionTag: "p",
    actions: "pt-2.5",
  },
  sidebar: {
    root: "mt-3 flex flex-col gap-1 px-2",
    icon: "contents",
    title: "font-medium text-ink-body text-label",
    titleTag: "p",
    description: "text-ink-faint text-xs leading-4",
    descriptionTag: "p",
  },
  sheet: {
    root: "flex w-80 max-w-full flex-col items-center gap-1 text-center",
    icon: "contents [&>svg]:size-5 [&>svg]:shrink-0 [&>svg]:text-ink-faint",
    title: "text-balance pt-2 font-medium text-ink text-title leading-5",
    titleTag: "h2",
    description: "text-pretty text-ink-muted text-label leading-5",
    descriptionTag: "p",
    actions: "pt-2.5",
  },
  table: {
    root: "flex flex-col items-center gap-1.5 px-6 py-24 text-center",
    icon: "contents",
    title: "text-balance font-medium text-ink text-title leading-5.5",
    titleTag: "h2",
    description: "text-pretty text-ink-muted text-label leading-5",
    descriptionTag: "p",
    actions: "pt-2",
  },
  inline: {
    root: "flex min-h-14 flex-col justify-center px-4 py-2",
    icon: "contents",
    title: "text-ink-secondary text-label leading-5",
    titleTag: "span",
    description: "text-ink-faint text-xs leading-4",
    descriptionTag: "span",
  },
  inbox: {
    root: "flex h-180 shrink-0 flex-col items-center justify-center gap-3.5",
    icon: "contents",
    content: "flex flex-col items-center gap-0.5",
    title: "font-medium text-ink text-sm leading-5",
    titleTag: "p",
    description: "text-ink-faint text-xs",
    descriptionTag: "p",
  },
  connect: {
    frame: "flex flex-1 items-center justify-center p-8 pb-24",
    root: "flex w-85 flex-col items-start gap-3.5",
    icon: "-ml-3.5 flex",
    content: "flex flex-col gap-1.5",
    title: "font-medium text-ink text-label leading-5",
    titleTag: "h2",
    description: "text-balance text-ink-muted text-label leading-5",
    descriptionTag: "p",
    actions: "flex items-center gap-2 pt-1",
  },
} as const satisfies Record<string, Look>;

type EmptyStateVariant = keyof typeof LOOKS;

const EmptyStateContext = createContext<Look>(LOOKS.pane);

function EmptyStateRoot({
  children,
  className,
  variant = "pane",
  ...props
}: ComponentProps<"div"> & { readonly variant?: EmptyStateVariant }) {
  const look: Look = LOOKS[variant];
  const body = (
    <div className={cn(look.root, className)} {...props}>
      {children}
    </div>
  );
  return (
    <EmptyStateContext value={look}>
      {look.frame === undefined ? (
        body
      ) : (
        <div className={look.frame}>{body}</div>
      )}
    </EmptyStateContext>
  );
}

function EmptyStateIcon({ children }: { readonly children: ReactNode }) {
  return <div className={use(EmptyStateContext).icon}>{children}</div>;
}

function EmptyStateContent({
  children,
  className,
}: {
  readonly children: ReactNode;
  readonly className?: string;
}) {
  return (
    <div className={cn(use(EmptyStateContext).content, className)}>
      {children}
    </div>
  );
}

function EmptyStateTitle({
  className,
  render,
  ...props
}: useRender.ComponentProps<"h2">) {
  const look = use(EmptyStateContext);
  return useRender({
    defaultTagName: look.titleTag,
    props: mergeProps<"h2">({ className: cn(look.title, className) }, props),
    render,
  });
}

function EmptyStateDescription({ className, ...props }: ComponentProps<"p">) {
  const look = use(EmptyStateContext);
  const Description = look.descriptionTag;
  return <Description className={cn(look.description, className)} {...props} />;
}

function EmptyStateActions({ children }: { readonly children: ReactNode }) {
  const { actions } = use(EmptyStateContext);
  if (actions === undefined) {
    return children;
  }
  return <div className={actions}>{children}</div>;
}

export const EmptyState = Object.assign(EmptyStateRoot, {
  Actions: EmptyStateActions,
  Art: EmptyStateArt,
  Content: EmptyStateContent,
  Description: EmptyStateDescription,
  Icon: EmptyStateIcon,
  Title: EmptyStateTitle,
});
