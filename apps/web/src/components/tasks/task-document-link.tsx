import type { DocumentId } from "@avazal/schema/documents/documents";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { documentQuery } from "@/documents/api/documents-queries";
import { openInNewTab } from "@/panes/open-in-new-tab";

export function TaskDocumentLink({
  id,
  onOpen,
  onFocus,
  onPointerEnter,
  ...props
}: Omit<ComponentProps<"a">, "href" | "onClick" | "id"> & {
  readonly id: DocumentId;
  readonly onOpen?: () => void;
}) {
  const client = useQueryClient();
  const prefetch = () => client.prefetchQuery(documentQuery(id));
  return (
    <Link
      {...props}
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
          return;
        }
        event.preventDefault();
        const href = event.currentTarget.getAttribute("href");
        if (href === null) {
          return;
        }
        onOpen?.();
        openInNewTab(href);
      }}
      onFocus={(event) => {
        prefetch();
        onFocus?.(event);
      }}
      onPointerEnter={(event) => {
        prefetch();
        onPointerEnter?.(event);
      }}
      search={{ document: id }}
      to="/w/files"
    />
  );
}
