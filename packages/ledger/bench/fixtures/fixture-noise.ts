import {
  FIXTURE_ORG_COUNT,
  FIXTURE_TODAY_START,
  fixtureEvent,
  ref,
} from "./fixture-event";
import {
  agentNoise,
  githubNoise,
  slackNoise,
  ticketNoise,
} from "./fixture-noise-drafts";
import {
  FIXTURE_PEOPLE_PER_ORG,
  githubActor,
  personName,
  slackActor,
  slackTeam,
} from "./fixture-people";
import { DAY, fixtureTicket, MINUTE, pick, topics } from "./fixture-topics";

const channels = [
  ["engineering", "CENG"],
  ["qa", "CQA"],
  ["releases", "CREL"],
  ["support", "CSUP"],
  ["ops", "COPS"],
  ["general", "CGEN"],
] as const;

const sample = (index: number, salt: number, size: number) =>
  Bun.hash.xxHash32(String(index), salt) % size;

const noiseOccurredAt = (index: number) => {
  const cohortSize = 97_000;
  const progress = (index % cohortSize) / cohortSize;
  const day = 76 - Math.floor(77 * Math.sqrt(progress));
  const daysAgo =
    day + (sample(index, 83, 100) < 8 ? 1 + sample(index, 89, 3) : 0);
  const minute =
    sample(index, 97, 100) < 79
      ? 8 * 60 + sample(index, 101, 10 * 60)
      : sample(index, 103, 24 * 60);
  return Date.parse(FIXTURE_TODAY_START) - daysAgo * DAY + minute * MINUTE;
};

export const noiseEvent = (index: number) => {
  const org =
    sample(index, 5, 100) < 45
      ? 0
      : 1 + sample(index, 11, FIXTURE_ORG_COUNT - 1);
  const person =
    sample(index, 17, 100) < 24 ? 0 : sample(index, 23, FIXTURE_PEOPLE_PER_ORG);
  const topic = pick(topics, sample(index, 29, topics.length));
  const family = sample(index, 37, 100);
  const variant = sample(index, 41, 100);
  const timestamp = noiseOccurredAt(index);
  const key = `noise-${index}`;
  const project = `background-${org}/${topic.component}`;
  const run = 1000 + sample(index, 43, 1250);
  if (family < 39) {
    const [channel, channelId] = pick(
      channels,
      sample(index, 47, channels.length)
    );
    const subject = `slack:${slackTeam(org)}/${channelId}/${Math.floor(timestamp / 1000)}.${index.toString().padStart(7, "0")}`;
    const actor =
      variant < 16
        ? `slack:bot:${slackTeam(org)}:digest`
        : slackActor(org, person);
    const noise = slackNoise(
      subject,
      channel,
      variant < 16 ? "Nightly Workflow" : personName(person),
      topic,
      variant
    );
    return fixtureEvent(
      org,
      "slack",
      key,
      timestamp,
      { ...noise, actor },
      variant > 88
        ? [ref(`github:${project}/pull/${run}`, "mentions", "derived")]
        : []
    );
  }
  if (family < 72) {
    const noise = githubNoise(project, run, topic, variant);
    const actor =
      noise.type === "github.check_run.completed"
        ? "github:bot:actions"
        : githubActor(org, person);
    return fixtureEvent(
      org,
      "github",
      key,
      timestamp,
      { ...noise, actor },
      noise.type === "github.pull_request.reviewed" ||
        noise.type === "github.check_run.completed"
        ? [ref(`github:${project}/pull/${run}`, "checks")]
        : []
    );
  }
  if (family < 84) {
    return fixtureEvent(
      org,
      "agent",
      key,
      timestamp,
      agentNoise(index, topic, variant)
    );
  }
  if (family < 97) {
    const ticket = fixtureTicket(org, run, "OPS");
    return fixtureEvent(
      org,
      "generic",
      key,
      timestamp,
      ticketNoise(ticket, topic, variant)
    );
  }
  return fixtureEvent(org, "generic", key, timestamp, {
    type: "monitoring.alert.received",
    subject: `monitoring:${project}/alerts/${index}`,
    actor: "monitoring:bot:watchdog",
    title: `Staging watchdog: ${topic.component} latency warning`,
    text: "Latency briefly exceeded the warning threshold on the staging canary. Auto-resolved in the next reporting interval.",
    data: {
      severity: "warning",
      environment: "staging",
      durationSeconds: 30 + variant,
    },
  });
};
