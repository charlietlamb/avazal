import {
  LinearComment,
  LinearCommentPage,
  LinearIssue,
  LinearIssuePage,
  LinearLabel,
  LinearState,
  LinearTeam,
  LinearUser,
  LinearView,
  LinearWorkspace,
} from "@avazal/schema/linear/linear";
import { Schema } from "effect";

const Nodes = <A, I>(item: Schema.Schema<A, I>) =>
  Schema.Struct({ nodes: Schema.Array(item) });

const PageInfo = Schema.Struct({
  hasNextPage: Schema.Boolean,
  endCursor: Schema.NullOr(Schema.String),
});

const cursorOf = ({ hasNextPage, endCursor }: typeof PageInfo.Type) =>
  hasNextPage ? endCursor : null;

const pageInfoOf = (nextCursor: string | null) => ({
  hasNextPage: nextCursor !== null,
  endCursor: nextCursor,
});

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
    members: Nodes(LinearUser),
  }),
  Schema.typeSchema(LinearTeam),
  {
    decode: ({ states, labels, members, ...team }) => ({
      ...team,
      states: states.nodes,
      labels: labels.nodes,
      members: members.nodes,
    }),
    encode: ({ states, labels, members, ...team }) => ({
      ...team,
      states: { nodes: states },
      labels: { nodes: labels },
      members: { nodes: members },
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
  Schema.Struct({ nodes: Schema.Array(WireIssue), pageInfo: PageInfo }),
  Schema.typeSchema(LinearIssuePage),
  {
    decode: ({ nodes, pageInfo }) => ({
      issues: nodes,
      nextCursor: cursorOf(pageInfo),
    }),
    encode: ({ issues, nextCursor }) => ({
      nodes: issues,
      pageInfo: pageInfoOf(nextCursor),
    }),
  }
);

const WireComment = Schema.transform(
  Schema.Struct({
    id: Schema.String,
    body: Schema.String,
    createdAt: Schema.Date,
    user: Schema.NullOr(
      Schema.Struct({
        id: Schema.String,
        name: Schema.String,
        avatarUrl: Schema.NullOr(Schema.String),
      })
    ),
    botActor: Schema.NullOr(
      Schema.Struct({
        name: Schema.NullOr(Schema.String),
        userDisplayName: Schema.NullOr(Schema.String),
        avatarUrl: Schema.NullOr(Schema.String),
      })
    ),
  }),
  Schema.typeSchema(LinearComment),
  {
    decode: ({ user, botActor, ...comment }) => {
      const onBehalf = botActor?.userDisplayName ?? null;
      return {
        ...comment,
        author:
          onBehalf === null
            ? {
                userId: user?.id ?? null,
                name: user?.name ?? botActor?.name ?? "Linear",
                avatarUrl: user?.avatarUrl ?? botActor?.avatarUrl ?? null,
                via: null,
              }
            : {
                userId: null,
                name: onBehalf,
                avatarUrl: botActor?.avatarUrl ?? null,
                via: botActor?.name ?? user?.name ?? null,
              },
      };
    },
    encode: ({ author, ...comment }) => ({
      ...comment,
      user:
        author.userId === null
          ? null
          : {
              id: author.userId,
              name: author.name,
              avatarUrl: author.avatarUrl,
            },
      botActor:
        author.via === null
          ? null
          : {
              name: author.via,
              userDisplayName: author.name,
              avatarUrl: author.avatarUrl,
            },
    }),
  }
);

const WireCommentPage = Schema.transform(
  Schema.Struct({ nodes: Schema.Array(WireComment), pageInfo: PageInfo }),
  Schema.typeSchema(LinearCommentPage),
  {
    decode: ({ nodes, pageInfo }) => ({
      comments: nodes,
      nextCursor: cursorOf(pageInfo),
    }),
    encode: ({ comments, nextCursor }) => ({
      nodes: comments,
      pageInfo: pageInfoOf(nextCursor),
    }),
  }
);

export const ISSUES_PER_PAGE = 50;
const COMMENTS_PER_PAGE = 50;

const PAGE_INFO = "pageInfo { hasNextPage endCursor }";

const ISSUE = `{
  id identifier url title description priority dueDate createdAt updatedAt
  state { id name type color }
  assignee { id name email avatarUrl }
  labels(first: 20) { nodes { id name color } }
  team { id key name }
}`;

const ISSUE_PAGE = `{ nodes ${ISSUE} ${PAGE_INFO} }`;

const COMMENT = `{
  id body createdAt
  user { id name avatarUrl }
  botActor { name userDisplayName avatarUrl }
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
      members(first: 250) { nodes { id name email avatarUrl } }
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
  Comments: operation(
    "Comments",
    `query Comments($id: String!, $after: String) {
      issue(id: $id) { comments(first: ${COMMENTS_PER_PAGE}, after: $after) { nodes ${COMMENT} ${PAGE_INFO} } }
    }`,
    Schema.Struct({ issue: Schema.Struct({ comments: WireCommentPage }) })
  ),
  IssueUpdate: operation(
    "IssueUpdate",
    `mutation IssueUpdate($id: String!, $input: IssueUpdateInput!) {
      issueUpdate(id: $id, input: $input) { success issue ${ISSUE} }
    }`,
    Schema.Struct({ issueUpdate: Schema.Struct({ issue: WireIssue }) })
  ),
  IssueCreate: operation(
    "IssueCreate",
    `mutation IssueCreate($input: IssueCreateInput!) {
      issueCreate(input: $input) { success issue ${ISSUE} }
    }`,
    Schema.Struct({ issueCreate: Schema.Struct({ issue: WireIssue }) })
  ),
  CommentCreate: operation(
    "CommentCreate",
    `mutation CommentCreate($input: CommentCreateInput!) {
      commentCreate(input: $input) { success comment ${COMMENT} }
    }`,
    Schema.Struct({ commentCreate: Schema.Struct({ comment: WireComment }) })
  ),
};
