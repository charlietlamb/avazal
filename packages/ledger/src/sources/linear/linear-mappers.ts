import { Effect, Schema } from "effect";
import type { Draft } from "../github/drafted";
import { clip, drafted, issueSubject } from "./linear-drafts";
import {
  Comment,
  Cycle,
  type Envelope,
  Issue,
  Project,
  withData,
} from "./linear-payloads";

type Mapper = (body: unknown) => Effect.Effect<readonly Draft[], unknown>;

const changed = (envelope: typeof Envelope.Type, ...fields: string[]) =>
  envelope.action === "update" &&
  fields.some((field) => envelope.updatedFrom?.[field] !== undefined);

const issueKind = (payload: typeof Envelope.Type) => {
  if (payload.action === "create") {
    return "created";
  }
  if (changed(payload, "stateId")) {
    return "moved";
  }
  if (changed(payload, "assigneeId")) {
    return "assigned";
  }
  if (changed(payload, "labelIds")) {
    return "labeled";
  }
  if (changed(payload, "priority")) {
    return "priority_changed";
  }
  return;
};

const assigneeIdOf = (issue: Issue) => {
  if (issue.assigneeId !== undefined) {
    return issue.assigneeId;
  }
  return issue.assignee === null ? null : issue.assignee?.id;
};

const issueFields = (issue: Issue) => ({
  owner: {
    "data.key": issue.identifier,
    "data.linearId": issue.id,
    "data.state": issue.state?.name,
    "data.stateType": issue.state?.type,
    "data.team": issue.team?.key,
    "data.assignee": issue.assignee?.name,
    "data.assigneeId": assigneeIdOf(issue),
    "data.priority": issue.priorityLabel,
    "data.priorityNumber": issue.priority ?? undefined,
    "data.project": issue.project?.name,
    "data.cycle": issue.cycle?.number,
    "data.createdAt": issue.createdAt,
  },
  human: {
    text: clip(65_536)(issue.description),
    "data.labels": issue.labels?.map(({ name }) => name),
  },
});

const issue: Mapper = (body) =>
  Effect.map(Schema.decodeUnknown(withData(Issue))(body), (payload) => {
    const kind = issueKind(payload);
    if (kind === undefined) {
      return [];
    }
    const { data } = payload;
    const stamp = kind === "created" ? "" : `:${data.updatedAt}`;
    return [
      drafted(
        `issue:${data.id}:${kind}${stamp}`,
        {
          type: `linear.issue.${kind}`,
          subject: issueSubject(data.identifier),
          title: clip(300)(data.title) ?? data.identifier,
          occurredAt: kind === "created" ? data.createdAt : data.updatedAt,
          url: payload.url,
          actor: payload.actor,
        },
        issueFields(data)
      ),
    ];
  });

const comment: Mapper = (body) =>
  Effect.map(Schema.decodeUnknown(withData(Comment))(body), (payload) => {
    const { data } = payload;
    const { issue: on } = data;
    if (payload.action !== "create" || on == null) {
      return [];
    }
    return [
      drafted(
        `comment:${data.id}`,
        {
          type: "linear.comment.created",
          subject: issueSubject(on.identifier),
          title: clip(300)(on.title) ?? on.identifier,
          occurredAt: data.createdAt,
          url: payload.url ?? on.url,
          actor: payload.actor,
        },
        {
          owner: {
            "data.key": on.identifier,
            "data.commentId": data.id,
          },
          human: { text: clip(65_536)(data.body) },
        }
      ),
    ];
  });

const projectKind = (payload: typeof Envelope.Type) => {
  if (payload.action === "create") {
    return "created";
  }
  return changed(payload, "statusId", "state") ? "status_changed" : undefined;
};

const project: Mapper = (body) =>
  Effect.map(Schema.decodeUnknown(withData(Project))(body), (payload) => {
    const kind = projectKind(payload);
    if (kind === undefined) {
      return [];
    }
    const { data } = payload;
    const stamp = kind === "created" ? "" : `:${data.updatedAt}`;
    return [
      drafted(
        `project:${data.id}:${kind}${stamp}`,
        {
          type: `linear.project.${kind}`,
          subject: `linear-project:${data.slugId ?? data.id}`,
          title: clip(300)(data.name) ?? data.id,
          occurredAt: kind === "created" ? data.createdAt : data.updatedAt,
          url: payload.url,
          actor: payload.actor,
        },
        {
          owner: {
            "data.linearId": data.id,
            "data.status": data.status?.name ?? data.state,
            "data.statusType": data.status?.type,
          },
          human: {},
        }
      ),
    ];
  });

const cycleKind = (
  payload: typeof Cycle.Type,
  envelope: typeof Envelope.Type
) => {
  if (envelope.action === "create") {
    return "created";
  }
  return changed(envelope, "completedAt") && payload.completedAt
    ? "completed"
    : undefined;
};

const cycle: Mapper = (body) =>
  Effect.map(Schema.decodeUnknown(withData(Cycle))(body), (payload) => {
    const { data } = payload;
    const kind = cycleKind(data, payload);
    if (kind === undefined) {
      return [];
    }
    const team = data.team?.key;
    const name = data.name ?? `Cycle ${data.number}`;
    return [
      drafted(
        `cycle:${data.id}:${kind}`,
        {
          type: `linear.cycle.${kind}`,
          subject: `linear-cycle:${team ? `${team}/${data.number}` : data.id}`,
          title: clip(300)(team ? `${team} ${name}` : name) ?? data.id,
          occurredAt:
            kind === "completed" && data.completedAt
              ? data.completedAt
              : data.createdAt,
          url: payload.url,
          actor: payload.actor,
        },
        {
          owner: {
            "data.linearId": data.id,
            "data.team": team,
            "data.number": data.number,
            "data.startsAt": data.startsAt,
            "data.endsAt": data.endsAt,
          },
          human: {},
        }
      ),
    ];
  });

export const LINEAR_MAPPERS: ReadonlyMap<string, Mapper> = new Map([
  ["Issue", issue],
  ["Comment", comment],
  ["Project", project],
  ["Cycle", cycle],
]);
