import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { createPortal } from "react-dom";
import { useComposerDropzone } from "@/chat/composer/use-composer-dropzone";
import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerDropOverlay } from "@/components/chat/composer/composer-drop-overlay";

export function ComposerFrame({
  children,
  expandDropzone = false,
  className,
  ...props
}: ComponentProps<"section"> & { readonly expandDropzone?: boolean }) {
  const { actions, meta } = useComposer();
  const attach = meta.capabilities.attach;
  const drop = useComposerDropzone(attach, actions.attach, expandDropzone);
  return (
    <section
      aria-label={meta.label}
      className={cn("relative", className)}
      data-composer=""
      ref={drop.ref}
      {...props}
    >
      {children}
      {drop.dragging && drop.target
        ? createPortal(<ComposerDropOverlay label={meta.label} />, drop.target)
        : null}
      {attach ? (
        <input
          className="hidden"
          multiple
          onChange={(event) => {
            actions.attach([...(event.target.files ?? [])]);
            event.target.value = "";
            meta.editor.ref.current?.focus();
          }}
          ref={meta.fileInput}
          tabIndex={-1}
          type="file"
        />
      ) : null}
    </section>
  );
}
