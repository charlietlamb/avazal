import { HttpApiGroup } from "@effect/platform";
import { Schema } from "effect";
import { LinearApi, LinearConnectionApi } from "../api/linear";
import {
  LinearComment,
  LinearCommentCreate,
  LinearIssue,
  LinearIssueCreate,
  LinearIssueKey,
  LinearIssueUpdate,
  LinearTeam,
  LinearView,
} from "../linear/linear";
import { LinearIssuesQuery } from "../linear/linear-api";
import { AgentAuthentication } from "./agent-authentication";
import { endpointOf, rpcFrom, rpcList } from "./rpc";

const IssueRef = Schema.Struct({
  key: LinearIssueKey.annotations({
    description:
      "The issue identifier, such as ENG-123, or its id, from linear_issues.",
  }),
});

const TEAM_FIELDS =
  "stateId, labelIds and assigneeId are ids from linear_teams. priority is 0 for none, then 1 urgent to 4 low. dueDate is YYYY-MM-DD.";

export class PublicLinearApi extends HttpApiGroup.make("linear")
  .add(
    rpcFrom("linear", "status", endpointOf(LinearConnectionApi, "status"), {
      scope: "linear:read",
      risk: "read",
      summary: "Check the Linear connection",
      description:
        "Whether your organization has connected Linear, and to which workspace. Every other linear_ tool fails with NotFound until someone connects it in Settings.",
    })
  )
  .add(
    rpcList("linear", "teams", endpointOf(LinearApi, "teams"), {
      scope: "linear:read",
      risk: "read",
      summary: "List Linear teams",
      description:
        "Linear teams by name, each with its workflow states, labels and members. Use their ids to filter linear_issues and to set state, labels or assignee in linear_create and linear_update.",
      item: LinearTeam,
    })
  )
  .add(
    rpcList("linear", "views", endpointOf(LinearApi, "views"), {
      scope: "linear:read",
      risk: "read",
      summary: "List Linear views",
      description:
        "Saved Linear views by name. Pass an id as view to linear_issues to list the issues in it.",
      item: LinearView,
    })
  )
  .add(
    rpcList("linear", "issues", endpointOf(LinearApi, "issues"), {
      scope: "linear:read",
      risk: "read",
      summary: "List Linear issues",
      description:
        "Issues assigned to you, or every issue in one team or saved view. Read one with linear_issue.",
      item: LinearIssue,
      filters: {
        team: LinearIssuesQuery.fields.team.annotations({
          description: "A team id from linear_teams.",
        }),
        view: LinearIssuesQuery.fields.view.annotations({
          description: "A view id from linear_views. Ignored when team is set.",
        }),
      },
    })
  )
  .add(
    rpcFrom("linear", "issue", endpointOf(LinearApi, "issue"), {
      scope: "linear:read",
      risk: "read",
      summary: "Read a Linear issue",
      resource: "linear-issues",
      description:
        "One issue with its description, state, priority, assignee, due date, labels and team. Read its comments with linear_comments.",
    }).setPayload(IssueRef)
  )
  .add(
    rpcFrom("linear", "create", endpointOf(LinearApi, "create"), {
      scope: "linear:write",
      risk: "outward",
      summary: "Create a Linear issue",
      description: `Creates an issue in Linear as you. teamId comes from linear_teams; description is markdown. ${TEAM_FIELDS}`,
    }).setPayload(LinearIssueCreate)
  )
  .add(
    rpcFrom("linear", "update", endpointOf(LinearApi, "update"), {
      scope: "linear:write",
      risk: "outward",
      summary: "Update a Linear issue",
      description: `Changes only the fields you pass. To mark an issue done, set stateId to the team's state whose type is completed; to cancel it, use the state whose type is canceled. Pass null to clear description, assignee or due date. ${TEAM_FIELDS}`,
    }).setPayload(
      Schema.Struct({ ...IssueRef.fields, ...LinearIssueUpdate.from.fields })
    )
  )
  .add(
    rpcList("linear", "comments", endpointOf(LinearApi, "comments"), {
      scope: "linear:read",
      risk: "read",
      summary: "Read a Linear issue's comments",
      description: "Comments on an issue, in Linear's order.",
      item: LinearComment,
      filters: IssueRef.fields,
    })
  )
  .add(
    rpcFrom("linear", "comment", endpointOf(LinearApi, "comment"), {
      scope: "linear:write",
      risk: "outward",
      summary: "Comment on a Linear issue",
      description: "Posts a markdown comment on the issue as you.",
    }).setPayload(
      Schema.Struct({ ...IssueRef.fields, ...LinearCommentCreate.fields })
    )
  )
  .middleware(AgentAuthentication) {}
