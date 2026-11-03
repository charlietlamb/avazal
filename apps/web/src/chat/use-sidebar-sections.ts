import type { SidebarPage } from "@avazal/schema/chat-api";
import type { ConversationId } from "@avazal/schema/chat-ids";
import {
  applySidebarEdit,
  type SidebarEdit,
} from "@avazal/schema/chat-sidebar-edits";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
} from "@avazal/schema/chat-sidebar-sections";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { sidebarQuery } from "@/chat/chat-queries";
import { editSidebarSections } from "@/chat/workspace-api";
import { useChatDirectory } from "@/components/chat/chat-context";

const withSections =
  (sections: readonly SidebarSection[]) => (page: SidebarPage | undefined) =>
    page === undefined ? page : { ...page, sections };

export function useSidebarSections() {
  const { workspaceId } = useChatDirectory();
  const { data } = useQuery({
    ...sidebarQuery(workspaceId),
    select: (page) => page.sections,
  });
  const sections = data ?? DEFAULT_SECTIONS;
  return {
    sections,
    sectionOf: (conversationId: ConversationId) =>
      sections.find((section) =>
        section.conversationIds.includes(conversationId)
      ) ?? null,
  };
}

export function useSidebarEdit() {
  const { workspaceId } = useChatDirectory();
  const queryClient = useQueryClient();
  const { queryKey } = sidebarQuery(workspaceId);
  return useMutation({
    mutationFn: (edit: SidebarEdit) =>
      workspaceId === null
        ? Promise.reject(new Error("No chat workspace"))
        : editSidebarSections(workspaceId, edit),
    onMutate: async (edit) => {
      await queryClient.cancelQueries({ queryKey });
      const previous = queryClient.getQueryData(queryKey);
      if (previous !== undefined) {
        queryClient.setQueryData(
          queryKey,
          withSections(applySidebarEdit(previous.sections, edit))
        );
      }
      return { previous };
    },
    onError: (_error, _edit, context) => {
      if (context?.previous !== undefined) {
        queryClient.setQueryData(queryKey, context.previous);
      }
    },
    onSuccess: (sections) => {
      queryClient.setQueryData(queryKey, withSections(sections));
    },
  });
}
