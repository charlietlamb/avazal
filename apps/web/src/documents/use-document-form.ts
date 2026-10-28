import type { Document } from "@avazal/schema/documents";
import { useForm, useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { saveDocument, saveDocumentDraft } from "@/documents/documents-api";
import { documentQuery, documentsQuery } from "@/documents/documents-queries";
import { INLINE_ERRORS } from "@/errors/error-policy";

const contentOf = (document: Document) =>
  document.draft?.markdown ?? document.markdown;

export function useDocumentForm(document: Document) {
  const queryClient = useQueryClient();
  const accepted = useRef(document);
  const [saved, setSaved] = useState(contentOf(document));
  const [editorKey, setEditorKey] = useState(document.node.revisionId);
  const save = useMutation({
    scope: { id: `document:${document.node.id}` },
    meta: INLINE_ERRORS,
    mutationFn: async (markdown: string) => {
      const base = accepted.current;
      if (markdown === contentOf(base)) {
        return base;
      }
      if (base.node.revisionId === null) {
        throw new Error("This document has no saved revision.");
      }
      const result =
        base.source === null
          ? await saveDocument({
              id: base.node.id,
              expectedRevisionId: base.node.revisionId,
              markdown,
            })
          : await saveDocumentDraft({
              id: base.node.id,
              baseRevisionId:
                base.draft?.baseRevisionId ?? base.node.revisionId,
              expectedGeneration: base.draft?.generation ?? 0,
              markdown,
            });
      accepted.current = result;
      return result;
    },
    onSuccess: (result) => {
      setSaved(contentOf(result));
      queryClient.setQueryData(documentQuery(result.node.id).queryKey, result);
      queryClient.invalidateQueries({ queryKey: documentsQuery().queryKey });
    },
  });
  const form = useForm({
    defaultValues: { markdown: contentOf(document) },
    listeners: {
      onChangeDebounceMs: 600,
      onChange: ({ formApi }) => save.mutate(formApi.state.values.markdown),
    },
  });
  const markdown = useStore(form.store, (state) => state.values.markdown);
  const dirty = markdown !== saved;
  const incoming =
    document.node.revisionId !== accepted.current.node.revisionId;
  useEffect(() => {
    if (
      document.node.revisionId === accepted.current.node.revisionId ||
      form.state.values.markdown !== contentOf(accepted.current)
    ) {
      return;
    }
    accepted.current = document;
    setSaved(contentOf(document));
    setEditorKey(document.node.revisionId);
    form.reset({ markdown: contentOf(document) });
  }, [document, form]);
  useBlocker({
    enableBeforeUnload: dirty,
    shouldBlockFn: async () => {
      if (!dirty) {
        return false;
      }
      try {
        await save.mutateAsync(form.state.values.markdown);
        return false;
      } catch {
        return true;
      }
    },
  });
  return {
    markdown,
    accept: (result: Document) => {
      accepted.current = result;
      setSaved(contentOf(result));
      setEditorKey(result.draft?.revisionId ?? result.node.revisionId);
      form.reset({ markdown: contentOf(result) });
    },
    editorKey,
    dirty,
    incoming,
    save,
    change: (value: string) => form.setFieldValue("markdown", value),
  };
}
