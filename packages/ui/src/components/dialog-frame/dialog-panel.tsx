import { DialogFrameClose } from "@avazal/ui/components/dialog-frame/dialog-frame-close";
import { DialogFrameDescription } from "@avazal/ui/components/dialog-frame/dialog-frame-description";
import { DialogFrameHeader } from "@avazal/ui/components/dialog-frame/dialog-frame-header";
import { DialogFrameHeading } from "@avazal/ui/components/dialog-frame/dialog-frame-heading";
import { DialogFrameRoot } from "@avazal/ui/components/dialog-frame/dialog-frame-root";
import { DialogFrameTitle } from "@avazal/ui/components/dialog-frame/dialog-frame-title";
import type { ComponentProps, ReactNode } from "react";

export function DialogPanel({
  children,
  description,
  pending,
  title,
  width,
  ...props
}: ComponentProps<typeof DialogFrameRoot> & {
  readonly description?: ReactNode;
  readonly title: ReactNode;
}) {
  return (
    <DialogFrameRoot pending={pending} width={width} {...props}>
      <DialogFrameHeader>
        <DialogFrameHeading>
          <DialogFrameTitle>{title}</DialogFrameTitle>
          {description === undefined ? null : (
            <DialogFrameDescription>{description}</DialogFrameDescription>
          )}
        </DialogFrameHeading>
        {width === "confirm" ? null : <DialogFrameClose disabled={pending} />}
      </DialogFrameHeader>
      {children}
    </DialogFrameRoot>
  );
}
