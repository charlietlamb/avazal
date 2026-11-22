import type { DocumentId } from "@avazal/schema/documents/documents";
import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { openInNewTab } from "@/tabs/store/tab-store";

export function TaskDocumentLink({
  id,
  name,
  onOpen,
  ...props
}: Omit<ComponentProps<"a">, "href" | "onClick" | "id"> & {
  readonly id: DocumentId;
  readonly name: string;
  readonly onOpen?: () => void;
}) {
  return (
    <Link
      {...props}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        onOpen?.();
        openInNewTab({ id, kind: "document", title: name });
      }}
      search={{ document: id }}
      to="/files"
    />
  );
}
