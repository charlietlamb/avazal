import type { ChatWorkspaceId, ConversationId } from "@avazal/schema/chat/ids";
import type { FileFilter, FileSort } from "@avazal/schema/chat/surfaces";
import type { PageRequest } from "@avazal/schema/public/page";

export type FileQuery = PageRequest & {
  readonly account?: ChatWorkspaceId | undefined;
  readonly conversation?: ConversationId | undefined;
  readonly kind?: FileFilter | undefined;
  readonly query?: string | undefined;
  readonly sort?: FileSort | undefined;
};
