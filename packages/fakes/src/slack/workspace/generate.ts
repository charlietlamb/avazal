import { seededRandom } from "../../server/seeded-random";
import { postMessage } from "../messages/messages";
import { changeReaction } from "../messages/reactions";
import { DEFAULT_WORKSPACE } from "./default-workspace";
import { addConversation, addUser } from "./setup";
import { tsOfMicros, type WorkspaceState } from "./workspace-state";

export interface FakeWorkspaceInput {
  readonly channels?: number;
  readonly dms?: number;
  readonly member?: string;
  readonly messagesPerChannel?: number;
  readonly reactionRate?: number;
  readonly seed?: number;
  readonly spanHours?: number;
  readonly threadRate?: number;
  readonly users?: number;
}

export interface FakeGeneratedWorkspace {
  readonly channels: readonly string[];
  readonly dms: readonly string[];
  readonly users: readonly string[];
}

const TOPICS = [
  "eng",
  "design",
  "sales",
  "support",
  "ops",
  "growth",
  "infra",
  "mobile",
  "data",
  "legal",
] as const;
const FIRST = ["Ada", "Ben", "Cleo", "Dev", "Eli", "Fay", "Gus", "Ivy"];
const LAST = ["Hart", "Kemp", "Lowe", "Moss", "Nash", "Park", "Reed", "Shaw"];
const WORDS = [
  "deploy",
  "review",
  "the",
  "latest",
  "build",
  "looks",
  "good",
  "can",
  "we",
  "ship",
  "this",
  "today",
  "metrics",
  "dashboard",
  "incident",
  "customer",
  "follow",
  "up",
  "on",
  "roadmap",
] as const;
const EMOJI = ["+1", "eyes", "tada", "white_check_mark", "fire", "heart"];
const HOUR_MICROS = 3_600_000_000;

const idOf = (prefix: string, index: number) =>
  `${prefix}${String(index + 1).padStart(5, "0")}`;

const range = (count: number) => Array.from({ length: count }, (_, i) => i);

export const generateWorkspace = (
  workspace: WorkspaceState,
  now: number,
  input: FakeWorkspaceInput = {}
): FakeGeneratedWorkspace => {
  const random = seededRandom(input.seed ?? 1);
  const member = input.member ?? DEFAULT_WORKSPACE.alice;
  const perChannel = input.messagesPerChannel ?? 40;
  const spanMicros = (input.spanHours ?? 72) * HOUR_MICROS;
  const startMicros = Math.max(1, now * 1000 - spanMicros);

  const users = range(input.users ?? 200).map((index) => {
    const id = idOf("U0GEN", index);
    const first = random.pick(FIRST);
    const last = random.pick(LAST);
    addUser(workspace, {
      id,
      name: `${first.toLowerCase()}.${last.toLowerCase()}${index}`,
      realName: `${first} ${last} ${index + 1}`,
      email: `gen${index + 1}@fake.example`,
    });
    return id;
  });
  const sentence = () =>
    range(random.int(3, 14))
      .map(() =>
        random.chance(0.05) ? `<@${random.pick(users)}>` : random.pick(WORDS)
      )
      .join(" ");

  const fill = (channel: string, members: readonly string[], count: number) => {
    const step = Math.max(1, Math.floor(spanMicros / Math.max(count, 1)));
    for (const index of range(count)) {
      const ts = tsOfMicros(startMicros + index * step);
      postMessage(workspace, now, {
        channel,
        user: random.pick(members),
        text: sentence(),
        ts,
      });
      if (random.chance(input.threadRate ?? 0.1)) {
        for (const reply of range(random.int(1, 4))) {
          postMessage(workspace, now, {
            channel,
            user: random.pick(members),
            text: sentence(),
            threadTs: ts,
            ts: tsOfMicros(startMicros + index * step + (reply + 1) * 1000),
          });
        }
      }
      if (random.chance(input.reactionRate ?? 0.2)) {
        const name = random.pick(EMOJI);
        for (const user of new Set(
          range(random.int(1, 3)).map(() => random.pick(members))
        )) {
          changeReaction(workspace, now, { channel, ts, user, name }, true);
        }
      }
    }
  };

  const channels = range(input.channels ?? 300).map((index) => {
    const id = idOf("C0GEN", index);
    const members = [
      member,
      ...new Set(range(random.int(3, 15)).map(() => random.pick(users))),
    ];
    addConversation(workspace, now, {
      id,
      kind: random.chance(0.1) ? "private_channel" : "public_channel",
      name: `${random.pick(TOPICS)}-${index + 1}`,
      members,
      topic: sentence(),
    });
    fill(id, members, perChannel);
    return id;
  });
  const dms = range(input.dms ?? 20).map((index) => {
    const id = idOf("D0GEN", index);
    const members = [member, users[index % users.length] ?? member];
    addConversation(workspace, now, { id, kind: "im", members });
    fill(id, members, Math.ceil(perChannel / 4));
    return id;
  });
  return { users, channels, dms };
};
