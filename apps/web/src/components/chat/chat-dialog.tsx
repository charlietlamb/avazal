import { DialogFrame } from "@avazal/ui/components/dialog-frame/dialog-frame";
import type { ComponentProps } from "react";

export function ChatDialog({
  children,
  description,
  pending,
  title,
  width,
  ...props
}: ComponentProps<typeof DialogFrame> & {
  readonly description?: string;
  readonly title: string;
}) {
  return (
    <DialogFrame pending={pending} width={width} {...props}>
      <DialogFrame.Header>
        <DialogFrame.Heading>
          <DialogFrame.Title>{title}</DialogFrame.Title>
          {description === undefined ? null : (
            <DialogFrame.Description>{description}</DialogFrame.Description>
          )}
        </DialogFrame.Heading>
        {width === "confirm" ? null : <DialogFrame.Close disabled={pending} />}
      </DialogFrame.Header>
      {children}
    </DialogFrame>
  );
}
