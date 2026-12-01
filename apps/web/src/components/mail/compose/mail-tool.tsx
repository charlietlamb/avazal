import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { ComposerTool } from "@/components/chat/composer/toolbar/composer-tool";

export function MailTool({ className, ...props }: ComponentProps<"button">) {
  return (
    <ComposerTool
      className={cn("size-7 rounded-item text-icon hover:text-icon", className)}
      {...props}
    />
  );
}
