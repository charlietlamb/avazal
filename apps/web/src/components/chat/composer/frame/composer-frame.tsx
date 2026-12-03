import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { useComposerDropzone } from "@/chat/composer/attachments/use-composer-dropzone";
import { ComposerDropOverlay } from "@/components/chat/composer/attachments/composer-drop-overlay";
import { useComposer } from "@/components/chat/composer/frame/composer-context";

export function ComposerFrame({
  children,
  expandDropzone = false,
  className,
  ...props
}: ComponentProps<"section"> & { readonly expandDropzone?: boolean }) {
  const {
    actions: { attach: attachFiles, focus },
    meta: {
      capabilities: { attach },
      label,
      fileInput,
    },
  } = useComposer();
  const { dragging, ref, target } = useComposerDropzone(
    attach,
    attachFiles,
    expandDropzone
  );
  return (
    <section
      aria-label={label}
      className={cn("relative", className)}
      data-composer=""
      ref={ref}
      {...props}
    >
      {children}
      {dragging && target
        ? createPortal(<ComposerDropOverlay label={label} />, target)
        : null}
      {attach ? (
        <input
          className="hidden"
          multiple
          onChange={(event) => {
            attachFiles([...(event.target.files ?? [])]);
            event.target.value = "";
            focus();
          }}
          ref={fileInput}
          tabIndex={-1}
          type="file"
        />
      ) : null}
    </section>
  );
}
