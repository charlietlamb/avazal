import { Button } from "@avazal/ui/components/buttons/button";
import { FOCUS_RING } from "@avazal/ui/lib/keyboard/focus";
import {
  buttonVariants,
  SOFT_FILL,
} from "@avazal/ui/lib/styles/buttons/button-variants";
import { cn } from "@avazal/ui/lib/utils";
import {
  CopyIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
  TrashIcon,
} from "@phosphor-icons/react";
import { use } from "react";
import type { AppButton, ButtonTone } from "@/chat/app-content/app-content";
import { useActionScope } from "@/components/chat/blocks/block-actions";
import { BlockButtonStyle } from "@/components/chat/blocks/block-button-style";
import { ActionSpinner } from "@/components/chat/feedback/action-spinner";
import { MessageBarTooltip } from "@/components/chat/message/hover-bar/message-bar-tooltip";
import { useServiceLabel } from "@/components/chat/shell/chat-context";

const ICONS: Readonly<Record<string, typeof CopyIcon>> = {
  thumbs_up: ThumbsUpIcon,
  thumbs_down: ThumbsDownIcon,
  copy: CopyIcon,
  trash: TrashIcon,
};

const TONE: Record<ButtonTone, string> = {
  primary: "bg-brand text-primary-foreground hover:bg-brand/90",
  default: cn(SOFT_FILL, "text-ink-menu"),
  danger: cn(SOFT_FILL, "text-destructive"),
};

const UNFURL_VARIANT = {
  primary: "tint",
  default: "soft",
  danger: "destructive",
} as const satisfies Record<ButtonTone, string>;

const UNFURL_SIZE = { md: "mail-sm", sm: "compact-xs" } as const;

const LOOK = {
  md: {
    base: "h-6.5 gap-1.5 rounded-control px-2.5 text-xs leading-4 tracking-control",
    arrow: "text-xs leading-4 opacity-50",
    tone: TONE,
  },
  sm: {
    base: "h-5.5 gap-1.5 rounded-item px-2 text-xs leading-4",
    arrow: "",
    tone: TONE,
  },
} satisfies Record<
  string,
  { arrow: string; base: string; tone: Record<ButtonTone, string> }
>;

export const BLOCK_CONTROL = `inline-flex shrink-0 items-center whitespace-nowrap font-medium outline-none transition-[background-color,filter,opacity] ${FOCUS_RING} disabled:opacity-60`;

export function BlockButton({
  button,
  id,
  size = "md",
}: {
  readonly button: AppButton;
  readonly id: string;
  readonly size?: keyof typeof LOOK;
}) {
  const scope = useActionScope();
  const service = useServiceLabel();
  const style = use(BlockButtonStyle);
  const look = LOOK[size];
  const Icon = button.icon && button.icon in ICONS ? ICONS[button.icon] : null;
  const content = Icon ? (
    <>
      <Icon aria-hidden className="size-4" />
      <span className="sr-only">{button.label}</span>
    </>
  ) : (
    <span>{button.label}</span>
  );
  const unfurl = style === "unfurl";
  const variant = UNFURL_VARIANT[button.tone];
  const buttonSize = UNFURL_SIZE[size];
  const legacyClassName = cn(BLOCK_CONTROL, look.base, look.tone[button.tone]);
  const unfurlClassName = "rounded-control";
  const iconClassName = Icon && "aspect-square justify-center px-0";
  const className = cn(
    unfurl
      ? buttonVariants({
          variant,
          size: buttonSize,
          className: unfurlClassName,
        })
      : legacyClassName,
    iconClassName
  );
  const arrow = (
    <span
      aria-hidden={style === "unfurl" ? true : undefined}
      className={look.arrow}
    >
      ↗
    </span>
  );
  if (button.url !== null) {
    return (
      <a
        className={className}
        href={button.url}
        rel="noreferrer"
        target="_blank"
        title={button.label}
      >
        {content}
        {arrow}
      </a>
    );
  }
  if (scope.mode === "none") {
    return <span className={className}>{content}</span>;
  }
  const pending = scope.pending === id;
  const provider = scope.mode === "provider" && service !== null;
  const controlProps = {
    "aria-busy": pending,
    disabled: scope.pending !== null,
    onClick: () => scope.run(id, button.action, button.confirm),
    title: provider ? undefined : button.label,
    type: "button" as const,
    children: (
      <>
        {pending ? <ActionSpinner /> : null}
        {content}
        {provider ? arrow : null}
      </>
    ),
  };
  const control = unfurl ? (
    <Button
      className={cn(unfurlClassName, iconClassName)}
      size={buttonSize}
      variant={variant}
      {...controlProps}
    />
  ) : (
    <button className={className} {...controlProps} />
  );
  return provider ? (
    <MessageBarTooltip label={`Opens in ${service}`}>
      {control}
    </MessageBarTooltip>
  ) : (
    control
  );
}
