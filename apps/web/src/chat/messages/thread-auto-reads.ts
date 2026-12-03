import type { ExternalId } from "@avazal/schema/chat/ids";

const readsByThread = new Map<string, Set<ExternalId>>();

export const forgetThreadReads = (scope: string) => {
  readsByThread.delete(scope);
};

export const claimThreadRead = (scope: string, messageId: ExternalId) => {
  const reads = readsByThread.get(scope) ?? new Set<ExternalId>();
  if (reads.has(messageId)) {
    return null;
  }
  reads.add(messageId);
  readsByThread.set(scope, reads);
  return (success: boolean) => {
    if (!success) {
      reads.delete(messageId);
    }
  };
};
