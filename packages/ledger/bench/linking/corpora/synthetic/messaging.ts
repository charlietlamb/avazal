import { fixtureEvent } from "../../../fixtures/fixture-event";
import { eventKey } from "./providers";
import type { Message, Org, Person, Repo } from "./types";

export const deployEvent = (
  org: Org,
  d: { id: number; repo: Repo; sha: string; t: number; text: string }
) => {
  const subject = `github:${d.repo.full}/deployments/${d.id}`;
  return fixtureEvent(org.n, "github", eventKey(org, "deploy", subject), d.t, {
    subject,
    type: "github.deployment.succeeded",
    title: `Production deploy: ${d.repo.name}`,
    text: d.text,
    data: { environment: "production", sha: d.sha },
  });
};

export const sessionEvent = (
  org: Org,
  d: {
    branch?: string;
    by: Person;
    harness: string;
    id: string;
    model: string;
    prUrl?: string;
    t: number;
    text: string;
    title: string;
  }
) => {
  const tokens = Number.parseInt(d.id.slice(0, 4), 16);
  return fixtureEvent(org.n, "agent", eventKey(org, "session", d.id), d.t, {
    type: "agent.session.completed",
    subject: `agent:${d.harness}-${d.id}`,
    actor: d.by.agent,
    title: d.title,
    text: d.text,
    data: {
      harness: d.harness,
      model: d.model,
      inputTokens: 20_000 + tokens * 3,
      outputTokens: 2000 + tokens,
      ...(d.branch ? { branch: d.branch } : {}),
      ...(d.prUrl ? { prUrl: d.prUrl } : {}),
    },
  });
};

export const slackThread = (
  org: Org,
  channel: { id: string; name: string },
  messages: readonly Message[]
) => {
  const stamps = messages.map(
    ({ t }) =>
      `${Math.floor(t / 1000)}.${String(org.counter.value++).padStart(6, "0")}`
  );
  return messages.map((message, index) => {
    const root = index === 0;
    const subject = `slack:${org.slackTeam}/${channel.id}/${stamps[index]}`;
    return fixtureEvent(
      org.n,
      "slack",
      eventKey(org, "slack", subject),
      message.t,
      {
        subject,
        type: root ? "slack.message.posted" : "slack.message.replied",
        actor: message.by.slack,
        title: `#${channel.name} · ${root ? "message" : "thread reply"}`,
        text: message.text,
        data: {
          channel: channel.name,
          channelId: channel.id,
          ts: stamps[index],
          displayName: message.by.name,
          ...(root ? {} : { threadTs: stamps[0] }),
          ...(message.files ? { files: message.files } : {}),
        },
      }
    );
  });
};
