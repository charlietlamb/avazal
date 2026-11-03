export const messageKey = (conversationId: string, messageId: string) =>
  `${conversationId}\u0000${messageId}`;
