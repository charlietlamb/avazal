import type { ChatWorkspaceId } from "@avazal/schema/chat/ids";
import type { MailAccountId } from "@avazal/schema/mail/events";
import type { Session } from "@avazal/schema/principal";

export interface DemoContext {
  readonly chatWorkspaceId: ChatWorkspaceId;
  readonly mailAccountId: MailAccountId;
  readonly now: Date;
  readonly owner: Session;
}

const MINUTE = 60_000;

export const minutesAgo = (context: DemoContext, minutes: number) =>
  new Date(context.now.getTime() - minutes * MINUTE);

export const minutesFromNow = (context: DemoContext, minutes: number) =>
  new Date(context.now.getTime() + minutes * MINUTE);
