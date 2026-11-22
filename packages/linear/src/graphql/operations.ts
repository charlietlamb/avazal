import {
  LinearIssue,
  LinearIssuePage,
  LinearLabel,
  LinearState,
  LinearTeam,
  LinearView,
  LinearWorkspace,
} from "@avazal/schema/linear/linear";
import { Schema } from "effect";

const Nodes = <A, I>(item: Schema.Schema<A, I>) =>
  Schema.Struct({ nodes: Schema.Array(item) });

const WireIssue = Schema.transform(
  Schema.Struct({ ...LinearIssue.fields, labels: Nodes(LinearLabel) }),
  Schema.typeSchema(LinearIssue),
  {
    decode: ({ labels, ...issue }) => ({ ...issue, labels: labels.nodes }),
    encode: ({ labels, ...issue }) => ({ ...issue, labels: { nodes: labels } }),
  }
);

const WireTeam = Schema.transform(
  Schema.Struct({
    ...LinearTeam.fields,
    states: Nodes(LinearState),
    labels: Nodes(LinearLabel),
  }),
  Schema.typeSchema(LinearTeam),
  {
    decode: ({ states, labels, ...team }) => ({
      ...team,
      states: states.nodes,
      labels: labels.nodes,
    }),
    encode: ({ states, labels, ...team }) => ({
      ...team,
      states: { nodes: states },
      labels: { nodes: labels },
    }),
  }
);

const WireView = Schema.transform(
  Schema.Struct({
    id: Schema.String,
    name: Schema.String,
    team: Schema.NullOr(Schema.Struct({ id: Schema.String })),
  }),
  Schema.typeSchema(LinearView),
  {
    decode: ({ team, ...view }) => ({ ...view, teamId: team?.id ?? null }),
    encode: ({ teamId, ...view }) => ({
      ...view,
      team: teamId === null ? null : { id: teamId },
    }),
  }
);

const WireIssuePage = Schema.transform(
  Schema.Struct({
    nodes: Schema.Array(WireIssue),
    pageInfo: Schema.Struct({
      hasNextPage: Schema.Boolean,
      endCursor: Schema.NullOr(Schema.String),
    }),
  }),
  Schema.typeSchema(LinearIssuePage),
  {
    decode: ({ nodes, pageInfo }) => ({
      issues: nodes,
      nextCursor: pageInfo.hasNextPage ? pageInfo.endCursor : null,
    }),
    encode: ({ issues, nextCursor }) => ({
      nodes: issues,
      pageInfo: { hasNextPage: nextCursor !== null, endCursor: nextCursor },
    }),
  }
);

export const ISSUES_PER_PAGE = 50;

const ISSUE_PAGE = `{
  nodes {
    id identifier url title description priority dueDate createdAt updatedAt
    state { id name type color }
    assignee { id name email avatarUrl }
    labels(first: 20) { nodes { id name color } }
    team { id key name }
  }
  pageInfo { hasNextPage endCursor }
}`;

export interface LinearOperation<A, I> {
  readonly data: Schema.Schema<A, I>;
  readonly name: string;
  readonly query: string;
}

const operation = <A, I>(
  name: string,
  query: string,
  data: Schema.Schema<A, I>
): LinearOperation<A, I> => ({ name, query, data });

export const LINEAR_OPERATIONS = {
  Workspace: operation(
    "Workspace",
    "query Workspace { organization { id name urlKey } }",
    Schema.Struct({ organization: LinearWorkspace })
  ),
  Teams: operation(
    "Teams",
    `query Teams { teams(first: 100) { nodes {
      id key name
      states(first: 50) { nodes { id name type color } }
      labels(first: 100) { nodes { id name color } }
    } } }`,
    Schema.Struct({ teams: Nodes(WireTeam) })
  ),
  Views: operation(
    "Views",
    "query Views { customViews(first: 100) { nodes { id name team { id } } } }",
    Schema.Struct({ customViews: Nodes(WireView) })
  ),
  Issues: operation(
    "Issues",
    `query Issues($filter: IssueFilter, $after: String, $includeArchived: Boolean) {
      issues(filter: $filter, first: ${ISSUES_PER_PAGE}, after: $after, includeArchived: $includeArchived, orderBy: updatedAt) ${ISSUE_PAGE}
    }`,
    Schema.Struct({ issues: WireIssuePage })
  ),
  ViewIssues: operation(
    "ViewIssues",
    `query ViewIssues($id: String!, $after: String) {
      customView(id: $id) { issues(first: ${ISSUES_PER_PAGE}, after: $after, orderBy: updatedAt) ${ISSUE_PAGE} }
    }`,
    Schema.Struct({ customView: Schema.Struct({ issues: WireIssuePage }) })
  ),
};
