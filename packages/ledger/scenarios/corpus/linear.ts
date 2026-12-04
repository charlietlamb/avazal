import { deliver } from "./delivery";

export const issue = (identifier: string, number: number) => ({
  identifier,
  id: `10000000-0000-4000-8000-${String(number).padStart(12, "0")}`,
  subject: `linear:${identifier}`,
  url: `https://linear.app/orchid-labs/issue/${identifier}`,
});

type Issue = ReturnType<typeof issue>;

interface IssueUpdate {
  readonly description: string;
  readonly displayName?: string;
  readonly occurredAt: string;
  readonly status?: "done";
  readonly title: string;
  readonly userId?: string;
}

export const linearIssue = (
  id: string,
  ticket: Issue,
  {
    occurredAt,
    title,
    description,
    status,
    userId = "20000000-0000-4000-8000-000000000017",
    displayName = "Morgan Vale",
  }: IssueUpdate
) => {
  const type = status === "done" ? "updated" : "created";
  const state = status === "done" ? "completed" : "started";
  return deliver(
    id,
    "linear",
    {
      type: `linear.issue.${type}`,
      subject: ticket.subject,
      occurredAt,
      actor: `linear:user:${userId}`,
      title,
      text: description,
      url: ticket.url,
      data: {
        identifier: ticket.identifier,
        displayName,
        status: status ?? "in_progress",
      },
    },
    {
      event: "Issue",
      payload: {
        type: "Issue",
        action: status === "done" ? "update" : "create",
        actor: { id: userId, name: displayName, type: "user" },
        createdAt: occurredAt,
        data: {
          id: ticket.id,
          identifier: ticket.identifier,
          title,
          description,
          url: ticket.url,
          updatedAt: occurredAt,
          state: {
            name: status === "done" ? "Done" : "In Progress",
            type: state,
          },
        },
        ...(status === "done"
          ? { updatedFrom: { stateId: "30000000-0000-4000-8000-000000000003" } }
          : {}),
      },
    }
  );
};
