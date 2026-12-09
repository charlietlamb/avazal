import type { SidebarPage } from "@avazal/schema/chat/api/read";
import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import {
  applySidebarEdit,
  type SidebarEdit,
} from "@avazal/schema/chat/sidebar/edits";
import {
  DEFAULT_SECTIONS,
  type SidebarSection,
} from "@avazal/schema/chat/sidebar/sections";
import {
  type QueryClient,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { editSidebarSections } from "@/chat/api/workspace-api";
import { sidebarQuery } from "@/chat/data/chat-queries";
import { ChatWorkspaceRequired } from "@/chat/workspace/chat-workspace-required";
import { useChatDirectory } from "@/components/chat/shell/chat-context";
import { optimisticMutation } from "@/data/mutate";
import type { ErrorMeta } from "@/errors/error-policy";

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

export const sidebarEditMutation = (
  queryClient: QueryClient,
  workspaceId: ChatWorkspaceId | null,
  run: (
    workspaceId: ChatWorkspaceId,
    edit: SidebarEdit
  ) => Promise<readonly SidebarSection[]>
) => {
  const { queryKey } = sidebarQuery(workspaceId);
  return {
    ...optimisticMutation<SidebarEdit, readonly SidebarSection[]>(queryClient, {
      run: (edit) =>
        workspaceId === null
          ? Promise.reject(new ChatWorkspaceRequired("EditSidebar"))
          : run(workspaceId, edit),
      scope: () => [queryKey],
      patch: (edit) =>
        queryClient.setQueryData(
          queryKey,
          (page) =>
            page && withSections(applySidebarEdit(page.sections, edit))(page)
        ),
      settle: () => Promise.resolve(),
    }),
    onSuccess: (sections: readonly SidebarSection[]) => {
      queryClient.setQueryData(queryKey, withSections(sections));
    },
  };
};

export function useSidebarEdit(meta?: ErrorMeta) {
  const { workspaceId } = useChatDirectory();
  const queryClient = useQueryClient();
  return useMutation({
    ...sidebarEditMutation(queryClient, workspaceId, editSidebarSections),
    meta,
  });
}
