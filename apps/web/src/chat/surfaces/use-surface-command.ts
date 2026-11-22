import type { Conversation } from "@avazal/schema/chat/chat";
import type { ExternalId } from "@avazal/schema/chat/ids";
import type { RichText } from "@avazal/schema/chat/messages/rich-text";
import type { NewListField } from "@avazal/schema/tasks/tasks";
import { useRef, useState } from "react";
import {
  type SurfaceIntent,
  type SurfaceKind,
  surfaceCommandOf,
  surfaceKinds,
  surfaceLimit,
} from "@/chat/surfaces/surface-command";
import { useCreateSurface } from "@/chat/surfaces/use-create-surface";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { INLINE_ERRORS } from "@/errors/error-policy";

export interface ListDraft {
  readonly cancel: () => void;
  readonly create: (title: string, fields: readonly NewListField[]) => void;
  readonly error: Error | null;
  readonly pending: boolean;
  readonly title: string;
}

interface Drafting {
  readonly restore: () => void;
  readonly title: string;
}

export function useSurfaceCommand(
  conversation: Conversation,
  threadRootId: ExternalId | null
) {
  const { capabilities, plan } = useChatDirectory();
  const canvas = useCreateSurface(conversation);
  const list = useCreateSurface(conversation, INLINE_ERRORS);
  const [request, setRequest] = useState<SurfaceIntent | null>(null);
  const [drafting, setDrafting] = useState<Drafting | null>(null);
  const chosen = useRef<SurfaceKind | null>(null);
  const kinds = surfaceKinds(capabilities, threadRootId);
  const limitOf = (kind: SurfaceKind) =>
    surfaceLimit(kind, plan, conversation.tabs);
  const draft: ListDraft | null =
    drafting === null
      ? null
      : {
          title: drafting.title,
          cancel: () => {
            setDrafting(null);
            drafting.restore();
          },
          create: (title, fields) =>
            list.mutate(
              { _tag: "List", title, fields },
              { onSuccess: () => setDrafting(null) }
            ),
          error: list.error,
          pending: list.isPending,
        };
  return {
    options: kinds.map((kind) => ({ kind, limit: limitOf(kind) })),
    list: draft,
    request,
    choose: (kind: SurfaceKind) => {
      chosen.current = kind;
      setRequest((current) => current && { ...current, kind });
    },
    changed: (content: RichText) => {
      chosen.current = null;
      setRequest(surfaceCommandOf(content, kinds));
    },
    submit: (
      content: RichText,
      restore: (content: RichText) => void
    ): "sent" | "held" | null => {
      const parsed = surfaceCommandOf(content, kinds);
      if (parsed === null) {
        return null;
      }
      const kind = chosen.current ?? parsed.kind;
      if (limitOf(kind) !== null) {
        return "held";
      }
      chosen.current = null;
      setRequest(null);
      if (kind === "list") {
        list.reset();
        setDrafting({ title: parsed.title, restore: () => restore(content) });
      } else {
        canvas.mutate(
          { _tag: "Canvas", title: parsed.title },
          { onError: () => restore(content) }
        );
      }
      return "sent";
    },
  };
}
