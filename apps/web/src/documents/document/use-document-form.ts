import type { Document } from "@avazal/schema/documents/documents";
import { useField, useForm, useStore } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useBlocker } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { DocumentWriteBlocked } from "@/documents/api/document-write-blocked";
import { saveDocument } from "@/documents/api/documents-api";
import {
  documentQuery,
  documentsQuery,
} from "@/documents/api/documents-queries";
import { saveConnectedDraft } from "@/documents/canvas/live/save-connected-draft";
import { INLINE_ERRORS } from "@/errors/error-policy";

const MAX_UNSAVED_MS = 5000;

const versionOf = (document: Document) =>
  `${document.node.revisionId}:${document.draft?.revisionId ?? ""}`;

const contentOf = (document: Document) =>
  document.draft?.markdown ?? document.markdown;

export function useDocumentForm(document: Document) {
  const queryClient = useQueryClient();
  const accepted = useRef(document);
  const [initialMarkdown] = useState(() => contentOf(document));
  const [saved, setSaved] = useState(initialMarkdown);
  const [acceptedVersion, setAcceptedVersion] = useState(() =>
    versionOf(document)
  );
  const [editorKey, setEditorKey] = useState(acceptedVersion);
  const save = useMutation({
    scope: { id: `document:${document.node.id}` },
    meta: INLINE_ERRORS,
    mutationFn: async (markdown: string) => {
      const base = accepted.current;
      if (markdown === contentOf(base)) {
        return base;
      }
      if (base.node.revisionId === null) {
        throw new DocumentWriteBlocked("NoSavedRevision");
      }
      const result =
        base.source === null
          ? await saveDocument({
              id: base.node.id,
              expectedRevisionId: base.node.revisionId,
              markdown,
            })
          : await saveConnectedDraft(base, markdown);
      accepted.current = result;
      return result;
    },
    onSuccess: (result) => {
      setSaved(contentOf(result));
      setAcceptedVersion(versionOf(result));
      queryClient.setQueryData(documentQuery(result.node.id).queryKey, result);
      queryClient.invalidateQueries({ queryKey: documentsQuery().queryKey });
    },
  });
  const form = useForm({
    defaultValues: { markdown: initialMarkdown },
    listeners: {
      onChangeDebounceMs: 600,
      onChange: ({ formApi }) => save.mutate(formApi.state.values.markdown),
    },
  });
  const field = useField({ form, name: "markdown" });
  const markdown = useStore(form.store, (state) => state.values.markdown);
  const dirty = markdown !== saved;
  useEffect(() => {
    if (!dirty || document.source === null) {
      return;
    }
    const timer = setTimeout(
      () => save.mutate(form.state.values.markdown),
      MAX_UNSAVED_MS
    );
    return () => clearTimeout(timer);
  }, [dirty, document.source, form, save.mutate]);
  const incoming = versionOf(document) !== acceptedVersion;
  useEffect(() => {
    if (versionOf(document) === versionOf(accepted.current)) {
      return;
    }
    if (contentOf(document) === contentOf(accepted.current)) {
      accepted.current = document;
      setAcceptedVersion(versionOf(document));
      return;
    }
    if (form.state.values.markdown !== contentOf(accepted.current)) {
      return;
    }
    accepted.current = document;
    setSaved(contentOf(document));
    setAcceptedVersion(versionOf(document));
    setEditorKey(versionOf(document));
    form.reset({ markdown: contentOf(document) }, { keepDefaultValues: true });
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
    accept: (result: Document, expectedMarkdown?: string) => {
      accepted.current = result;
      setSaved(contentOf(result));
      setAcceptedVersion(versionOf(result));
      if (
        expectedMarkdown !== undefined &&
        form.state.values.markdown !== expectedMarkdown
      ) {
        return;
      }
      setEditorKey(versionOf(result));
      form.reset({ markdown: contentOf(result) }, { keepDefaultValues: true });
    },
    editorKey,
    dirty,
    incoming,
    save,
    change: field.handleChange,
  };
}
