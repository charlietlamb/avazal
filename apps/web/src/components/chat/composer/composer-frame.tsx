import { cn } from "@avazal/ui/lib/utils";
import type { ComponentProps } from "react";
import { useComposerDropzone } from "@/chat/composer/use-composer-dropzone";
import { useComposer } from "@/components/chat/composer/composer-context";
import { ComposerDropOverlay } from "@/components/chat/composer/composer-drop-overlay";

export function ComposerFrame({
  children,
  className,
  ...props
}: ComponentProps<"section">) {
  const { actions, meta } = useComposer();
  const attach = meta.capabilities.attach;
  const drop = useComposerDropzone(attach, actions.attach);
  return (
    <section
      aria-label={meta.label}
      className={cn("relative font-system", className)}
      data-composer=""
      {...drop.dropzone}
      {...props}
    >
      {children}
      {drop.dragging ? <ComposerDropOverlay /> : null}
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
