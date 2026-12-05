import type { Document } from "@avazal/schema/documents/documents";
import type { DocumentOperation } from "@avazal/schema/documents/sync";
import { toast } from "@avazal/ui/components/toast/show-toast";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";
import { memberName } from "@/chat/directory/chat-directory";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { restoreDocument } from "@/documents/api/documents-api";
import { documentQuery } from "@/documents/api/documents-queries";

export function useReplacedToast({
  document,
  editor,
  onRestored,
  operation,
}: {
  readonly document: Document;
  readonly editor: string | undefined;
  readonly onRestored: (document: Document) => void;
  readonly operation: DocumentOperation | undefined;
}) {
  const client = useQueryClient();
  const { members } = useChatDirectory();
  const replaced =
    operation?.state === "verified" ? operation.replacedRevisionId : undefined;
  const show = useEffectEvent((revisionId: NonNullable<typeof replaced>) => {
    const who = editor === undefined ? "Someone" : memberName(members, editor);
    const restore = () => {
      const head = document.node.revisionId;
      if (head === null) {
        return;
      }
      restoreDocument({
        id: document.node.id,
        revisionId,
        expectedRevisionId: head,
        expectedGeneration: document.draft?.generation ?? 0,
      }).then(
        (result) => {
          client.setQueryData(documentQuery(result.node.id).queryKey, result);
          onRestored(result);
        },
        () => undefined
      );
    };
    toast.info({
      action: { label: "Restore", run: restore, shortcut: "undo" },
      detail: `${who} edited it in Slack`,
      id: `canvas-replaced:${revisionId}`,
      title: "Your paragraph was replaced",
    });
  });
  useEffect(() => {
    if (replaced) {
      show(replaced);
    }
  }, [replaced]);
}
