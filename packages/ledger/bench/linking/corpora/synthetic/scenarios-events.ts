import {
  chainEventWriter,
  type FixtureEvent,
} from "../../../fixtures/fixture-event";

const minute = 60_000;

export const scenarioEvents = (org: number, prefix: string, start: number) => {
  let offset = 0;
  const write = chainEventWriter(org, prefix, start, minute);
  const emit = (
    source: Parameters<typeof write>[0],
    draft: Parameters<typeof write>[3]
  ) => write(source, `event-${offset}`, offset++, draft);

  const github = (repo: string, path: string) => {
    const full = `${prefix}/${repo}`;
    return {
      subject: `github:${full}/${path}`,
      url: `https://github.com/${full}/${path}`,
      data: { repo: full },
    };
  };

  return {
    pull: (
      repo: string,
      number: number,
      title: string,
      text?: string,
      end?: "merged" | "closed"
    ) => {
      const base = github(repo, `pull/${number}`);
      const opened = emit("github", {
        ...base,
        type: "github.pull_request.opened",
        actor: `github:user:${org}`,
        title,
        text,
        data: { ...base.data, number },
      });
      return end
        ? ([
            opened,
            emit("github", {
              ...base,
              type: `github.pull_request.${end}`,
              actor: opened.input.actor,
              title,
              data: { ...base.data, number, state: end },
            }),
          ] as const)
        : ([opened] as const);
    },
    ticket: (key: string, title: string, text?: string) =>
      emit("generic", {
        subject: `linear:${key}`,
        type: "linear.issue.created",
        actor: `linear:user:${org}`,
        url: `https://linear.app/${prefix}/issue/${key}`,
        data: { identifier: key },
        title,
        text,
      }),
    post: (
      channel: string,
      text: string,
      {
        root,
        by = root ? "reply" : channel,
        benchContextOnly,
      }: { root?: FixtureEvent; by?: string; benchContextOnly?: boolean } = {}
    ) => {
      const channelId = `C${org}-${channel}`;
      const ts = `${(start + offset * minute) / 1000}.000000`;
      return emit("slack", {
        type: root ? "slack.message.replied" : "slack.message.posted",
        subject: `slack:T${org}/${channelId}/${ts}`,
        actor: `slack:user:${org}-${by}`,
        title: channel,
        text,
        data: {
          channel,
          channelId,
          ts,
          ...(root ? { threadTs: root.input.data?.ts } : {}),
          ...(benchContextOnly ? { benchContextOnly: true } : {}),
        },
      });
    },
  };
};
