import {
  INLINE_REF,
  INLINE_REF_DETAIL,
  INLINE_REF_ICON,
  INLINE_REF_LABEL,
} from "@avazal/ui/lib/text/inline-ref";
import { cn } from "@avazal/ui/lib/utils";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type { ComponentProps } from "react";

function InlineRefRoot({
  className,
  render,
  ...props
}: useRender.ComponentProps<"span">) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">({ className: cn(INLINE_REF, className) }, props),
    render,
  });
}

function InlineRefIcon({ className, ...props }: ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn(INLINE_REF_ICON, className)}
      {...props}
    />
  );
}

function InlineRefLabel({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn(INLINE_REF_LABEL, className)} {...props} />;
}

function InlineRefDetail({ className, ...props }: ComponentProps<"span">) {
  return <span className={cn(INLINE_REF_DETAIL, className)} {...props} />;
}

export const InlineRef = Object.assign(InlineRefRoot, {
  Detail: InlineRefDetail,
  Icon: InlineRefIcon,
  Label: InlineRefLabel,
});
