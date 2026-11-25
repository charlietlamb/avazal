export interface FakeLinearUser {
  readonly avatarUrl: string | null;
  readonly email: string;
  readonly id: string;
  readonly name: string;
}

export interface FakeLinearIssueInput {
  readonly assignee?: FakeLinearUser | null;
  readonly description?: string | null;
  readonly dueDate?: string | null;
  readonly labels?: readonly string[];
  readonly priority?: 0 | 1 | 2 | 3 | 4;
  readonly state?: string;
  readonly title: string;
}

type Wire = Readonly<Record<string, unknown>>;

const uuid = (kind: number, n: number) =>
  `00000000-0000-4000-8${kind}00-${n.toString(16).padStart(12, "0")}`;

export const FAKE_LINEAR_USERS = {
  alice: {
    id: uuid(1, 1),
    name: "Alice",
    email: "alice@example.com",
    avatarUrl: null,
  },
  bob: {
    id: uuid(1, 2),
    name: "Bob",
    email: "bob@example.com",
    avatarUrl: null,
  },
} satisfies Record<string, FakeLinearUser>;

const STATES = [
  { id: uuid(2, 1), name: "Backlog", type: "backlog", color: "#bec2c8" },
  { id: uuid(2, 2), name: "Todo", type: "unstarted", color: "#e2e2e2" },
  { id: uuid(2, 3), name: "In Progress", type: "started", color: "#f2c94c" },
  { id: uuid(2, 4), name: "Done", type: "completed", color: "#5e6ad2" },
  { id: uuid(2, 5), name: "Canceled", type: "canceled", color: "#95a2b3" },
];

const LABELS = [
  { id: uuid(3, 1), name: "Bug", color: "#eb5757" },
  { id: uuid(3, 2), name: "Feature", color: "#bb87fc" },
];

const COMPARATORS: Readonly<
  Record<string, (value: unknown, operand: unknown) => boolean>
> = {
  eq: (value, operand) => value === operand,
  neq: (value, operand) => value !== operand,
  in: (value, operand) => (operand as unknown[]).includes(value),
  eqIgnoreCase: (value, operand) =>
    String(value).toLowerCase() === String(operand).toLowerCase(),
  some: (value, operand) =>
    ((value as { nodes?: unknown[] })?.nodes ?? []).some((node) =>
      matches(node, operand)
    ),
};

/* Enough of Linear's IssueFilter for every filter the provider sends. */
export const matches = (value: unknown, filter: unknown): boolean =>
  Object.entries((filter ?? {}) as Wire).every(([key, operand]) => {
    if (key === "or") {
      return (operand as unknown[]).some((part) => matches(value, part));
    }
    if (key === "and") {
      return (operand as unknown[]).every((part) => matches(value, part));
    }
    const compare = COMPARATORS[key];
    return compare
      ? compare(value, operand)
      : matches((value as Wire | null)?.[key], operand);
  });

export const makeLinearFakeState = (now: () => number) => {
  const workspace = { id: uuid(4, 1), name: "Fake Linear", urlKey: "fake" };
  const team = { id: uuid(5, 1), key: "ENG", name: "Engineering" };
  const issues: Wire[] = [];
  const users = new Map<string, FakeLinearUser>(
    Object.values(FAKE_LINEAR_USERS).map((user) => [user.id, user])
  );
  const views = [
    {
      id: uuid(6, 1),
      name: "Bugs",
      team: { id: team.id },
      filter: { labels: { some: { name: { eq: "Bug" } } } },
    },
  ];

  const addIssue = (input: FakeLinearIssueInput) => {
    const number = issues.length + 1;
    const identifier = `${team.key}-${number}`;
    const at = new Date(now()).toISOString();
    const issue = {
      id: uuid(7, number),
      identifier,
      number,
      url: `https://linear.app/${workspace.urlKey}/issue/${identifier}`,
      title: input.title,
      description: input.description ?? null,
      priority: input.priority ?? 0,
      dueDate: input.dueDate ?? null,
      createdAt: at,
      updatedAt: at,
      state: STATES.find(({ name }) => name === (input.state ?? "Todo")),
      assignee: input.assignee ?? null,
      labels: {
        nodes: LABELS.filter(({ name }) => input.labels?.includes(name)),
      },
      team,
    };
    if (input.assignee) {
      users.set(input.assignee.id, input.assignee);
    }
    issues.unshift(issue);
    return issue;
  };
  const comments = new Map<string, Wire[]>();
  let commented = 0;

  const changeOf = (field: string, value: unknown): [string, unknown] => {
    switch (field) {
      case "stateId":
        return ["state", STATES.find(({ id }) => id === value)];
      case "assigneeId":
        return ["assignee", value === null ? null : users.get(String(value))];
      case "labelIds": {
        const ids = value as readonly string[];
        const labels = LABELS.filter(({ id }) => ids.includes(id));
        return [
          "labels",
          labels.length === ids.length ? { nodes: labels } : undefined,
        ];
      }
      default:
        return [field, value];
    }
  };

  const issue = (key: unknown) =>
    issues.find(({ id, identifier }) => id === key || identifier === key);

  const update = (key: unknown, input: Wire) => {
    const found = issue(key);
    if (found === undefined) {
      return "issue";
    }
    const changes: Record<string, unknown> = {};
    for (const [field, value] of Object.entries(input)) {
      const [target, changed] = changeOf(field, value);
      if (changed === undefined) {
        return field;
      }
      changes[target] = changed;
    }
    const index = issues.indexOf(found);
    issues[index] = {
      ...found,
      ...changes,
      updatedAt: new Date(now()).toISOString(),
    };
    return issues[index];
  };

  const create = ({
    teamId,
    title,
    createAsUser: _asUser,
    displayIconUrl: _iconUrl,
    ...rest
  }: Wire) => {
    if (teamId !== team.id || typeof title !== "string" || title === "") {
      return "teamId";
    }
    const created = addIssue({ title });
    const updated = update(created.id, rest);
    if (typeof updated === "string") {
      issues.shift();
    }
    return updated;
  };

  const addComment = (
    key: unknown,
    body: string,
    asUser: string | undefined,
    iconUrl: string | undefined
  ) => {
    const found = issue(key);
    if (found === undefined || body.trim() === "") {
      return;
    }
    const comment = {
      id: uuid(8, ++commented),
      body,
      createdAt: new Date(now()).toISOString(),
      user:
        asUser === undefined
          ? {
              id: FAKE_LINEAR_USERS.alice.id,
              name: FAKE_LINEAR_USERS.alice.name,
              avatarUrl: FAKE_LINEAR_USERS.alice.avatarUrl,
            }
          : null,
      botActor:
        asUser === undefined
          ? null
          : {
              name: "Avazal",
              userDisplayName: asUser,
              avatarUrl: iconUrl ?? null,
            },
    };
    const id = String(found.id);
    comments.set(id, [...(comments.get(id) ?? []), comment]);
    return comment;
  };

  addIssue({ title: "Set up the Linear sync", state: "Done", priority: 3 });
  addIssue({
    title: "Export hangs on large CSVs",
    state: "In Progress",
    priority: 1,
    labels: ["Bug"],
    assignee: FAKE_LINEAR_USERS.alice,
    dueDate: "2026-12-01",
  });
  addIssue({ title: "Dark mode for the settings page", labels: ["Feature"] });

  return {
    workspace,
    addIssue,
    teams: () => [
      {
        ...team,
        states: { nodes: STATES },
        labels: { nodes: LABELS },
        members: { nodes: [...users.values()] },
      },
    ],
    views: () => views.map(({ filter: _filter, ...view }) => view),
    viewFilter: (id: unknown) => views.find((view) => view.id === id)?.filter,
    issues: (filter: unknown) =>
      issues.filter((issue) => matches(issue, filter)),
    update,
    create,
    addComment,
    comments: (key: unknown) => {
      const found = issue(key);
      return found === undefined
        ? undefined
        : (comments.get(String(found.id)) ?? []);
    },
  };
};

export type LinearFakeState = ReturnType<typeof makeLinearFakeState>;
