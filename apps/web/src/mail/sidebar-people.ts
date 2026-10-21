import type { ThreadRow } from "@avazal/schema/mail-ai";
import { senderName } from "@/mail/addresses";

const PEOPLE_LIMIT = 8;

export interface SidebarPerson {
  readonly email: string;
  readonly latestAt: Date;
  readonly name: string;
  readonly threads: readonly ThreadRow[];
  readonly unread: number;
}

const newestFirst = (left: ThreadRow, right: ThreadRow) =>
  right.lastMessageAt.getTime() - left.lastMessageAt.getTime();

const toPerson = (threads: readonly ThreadRow[]): SidebarPerson | null => {
  const [latest] = threads;
  if (latest === undefined) {
    return null;
  }
  return {
    email: latest.fromEmail.toLowerCase(),
    name: senderName(latest.from, latest.fromEmail),
    latestAt: latest.lastMessageAt,
    threads,
    unread: threads.filter((thread) => thread.unread).length,
  };
};

export const groupPeople = (
  threads: readonly ThreadRow[],
  limit = PEOPLE_LIMIT
): readonly SidebarPerson[] => {
  const byEmail = new Map<string, ThreadRow[]>();
  for (const thread of threads.toSorted(newestFirst)) {
    const email = thread.fromEmail.toLowerCase();
    const group = byEmail.get(email);
    if (group) {
      group.push(thread);
    } else {
      byEmail.set(email, [thread]);
    }
  }
  return [...byEmail.values()]
    .slice(0, limit)
    .flatMap((group) => toPerson(group) ?? []);
};

export const personOf = (
  people: readonly SidebarPerson[],
  threadId: string | null
) =>
  threadId === null
    ? undefined
    : people.find((person) =>
        person.threads.some((thread) => thread.id === threadId)
      );
