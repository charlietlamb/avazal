import { cn } from "@avazal/ui/lib/utils";
import { useRender } from "@base-ui/react/use-render";
import type { ReactNode } from "react";

export function DetailsActionRow({
  children,
  icon,
  render,
  tone = "default",
  trailing,
}: {
  readonly children: ReactNode;
  readonly icon: ReactNode;
  readonly render?: useRender.ComponentProps<"div">["render"];
  readonly tone?: "default" | "danger";
  readonly trailing?: ReactNode;
}) {
  return useRender({
    defaultTagName: "div",
    render,
    props: {
      className: cn(
        "flex h-9 w-full shrink-0 items-center gap-2.5 rounded-lg text-left text-label leading-5 [&_svg]:size-3.5 [&_svg]:shrink-0",
        tone === "danger"
          ? "text-destructive"
          : "text-ink-body [&_svg]:text-icon"
      ),
      children: (
        <>
          {icon}
          <span className="flex-1">{children}</span>
          {trailing}
        </>
      ),
    },
  });
}
