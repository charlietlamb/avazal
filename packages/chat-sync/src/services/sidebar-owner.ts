import type { Writer } from "./write-context";

export const sidebarOwner = (writer: Writer) => ({
  accountId: writer.viewer.accountId,
  organizationId: writer.viewer.workspace.organizationId,
  workspaceId: writer.workspaceId,
});
