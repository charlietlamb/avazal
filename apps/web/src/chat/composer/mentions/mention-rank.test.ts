import { describe, expect, test } from "bun:test";
import { chatBoard } from "@avazal/fixtures/chat-boards";
import type { RunView } from "@avazal/schema/agents/runs/run";
import type { Conversation, Member } from "@avazal/schema/chat/chat";
import { ExternalId } from "@avazal/schema/chat/ids";
import type { PaneSummary } from "@avazal/schema/refs/object-summary";
import {
  broadcastRanges,
  mentionPriority,
  suggestionToken,
  type TokenSuggestion,
} from "@/chat/composer/mentions/autocomplete";
import {
  type MentionSignals,
  type MentionSources,
  mentionCandidates,
} from "@/chat/composer/mentions/mention-candidates";
import { rankMentions } from "@/chat/composer/mentions/mention-rank";
import {
  affinityMap,
  speakersOf,
} from "@/chat/composer/mentions/use-mention-signals";
import { FIXTURE_RUNS } from "@/components/dev/agents/agent-fixtures";
import {
  fixtureConversation,
  fixtureMembers,
} from "@/components/dev/chat/fixtures/chat-fixture-board";

const NOW = new Date("2026-11-15T12:00:00Z").getTime();
const DAY = 86_400_000;
const board = chatBoard(new Date(NOW));
const base = fixtureMembers(board)[0] as Member;
const channelBase = fixtureConversation(
  board.conversations.find((entry) => entry.fields.name === "design") ??
    (board.conversations[0] as (typeof board.conversations)[number])
);
const runBase = (FIXTURE_RUNS[0] as (typeof FIXTURE_RUNS)[number]).view;

const idOf = (name: string) =>
  ExternalId.make(`U0${name.toUpperCase().replace(/\W/g, "")}`);

const person = (name: string, overrides: Partial<Member> = {}): Member => ({
  ...base,
  externalId: idOf(name),
  orgExternalId: ExternalId.make("E0AUTUMN"),
  name,
  displayName: null,
  email: null,
  kind: "person",
  deleted: false,
  ...overrides,
});

const external = (name: string) =>
  person(name, { orgExternalId: ExternalId.make("E0NORTHWIND") });

const bot = (name: string) => person(name, { kind: "bot" });

const channel = (
  name: string,
  overrides: Partial<Conversation> = {}
): Conversation => ({
  ...channelBase,
  externalId: ExternalId.make(`C0${name.toUpperCase().replace(/\W/g, "")}`),
  name,
  archived: false,
  latestMessageAt: null,
  ...overrides,
});

const mail = (title: string, daysAgo = 1): PaneSummary => ({
  _tag: "MailThread",
  id: `mthr_${title}`,
  url: `https://mail.example/${title}`,
  title,
  lastAt: new Date(NOW - daysAgo * DAY),
});

const event = (title: string, daysAway: number): PaneSummary => ({
  _tag: "CalendarEvent",
  id: `cevt_${title}`,
  url: `https://calendar.example/${title}`,
  title,
  time: {
    _tag: "Timed",
    start: new Date(NOW + daysAway * DAY),
    end: new Date(NOW + daysAway * DAY + 3_600_000),
    timeZone: "UTC",
  },
  meetingLink: null,
});

const run = (title: string, daysAgo = 1): RunView => ({
  ...runBase,
  id: `arun_${title.replace(/\W/g, "")}` as RunView["id"],
  title,
  updatedAt: new Date(NOW - daysAgo * DAY),
});

interface Scene {
  readonly affinity?: Readonly<Record<string, number>>;
  readonly inChannel?: readonly Member[];
  readonly speakers?: Readonly<Record<string, number>>;
  readonly where?: Conversation;
}

const ranked = (
  query: string,
  sources: Partial<MentionSources>,
  scene: Scene = {}
) => {
  const where = scene.where ?? channel("design");
  const inChannel = new Set(
    (scene.inChannel ?? sources.members ?? []).map(
      ({ externalId }) => externalId
    )
  );
  const signals: MentionSignals = {
    affinity: new Map(Object.entries(scene.affinity ?? {})),
    band: mentionPriority(inChannel, board.orgs),
    now: NOW,
    outside: (member) => !inChannel.has(member.externalId),
    speakers: new Map(
      Object.entries(scene.speakers ?? {}).map(([name, weight]) => [
        idOf(name),
        weight,
      ])
    ),
  };
  return rankMentions(
    mentionCandidates(
      {
        broadcasts: broadcastRanges(where),
        channels: [],
        groups: [],
        members: [],
        objects: [],
        runs: [],
        ...sources,
      },
      signals
    ),
    query
  );
};

const label = (suggestion: TokenSuggestion) => {
  switch (suggestion.kind) {
    case "member":
      return suggestion.member.name;
    case "broadcast":
      return `@${suggestion.range}`;
    case "channel":
      return `#${suggestion.conversation.name}`;
    case "group":
      return `@${suggestion.group.handle}`;
    case "object":
      return suggestion.summary.title;
    case "run":
      return `run:${suggestion.run.title}`;
    default:
      return `:${suggestion.name}:`;
  }
};

const labels = (suggestions: readonly TokenSuggestion[]) =>
  suggestions.map(label);

describe("the @hi menu from the recording", () => {
  const teammates = [
    person("Hileamlak Tesfaye"),
    person("Hippolyte Laurent"),
    person("Hirad Sab"),
    person("Anam Hira"),
    person("Jithin Kumar"),
  ];
  const katie = external("Katie Hicks");
  const sources: Partial<MentionSources> = {
    members: [...teammates, katie],
    channels: [channel("autumn-archil"), channel("autumn-thirdlayer")],
    objects: [mail("this is the plan"), mail("shipped it"), mail("think so")],
    runs: [run("hi"), run("hi", 2)],
  };
  const menu = labels(ranked("hi", sources, { inChannel: teammates }));

  test("people lead, prefixes before word starts, the external person last", () => {
    expect(menu.slice(0, 5)).toEqual([
      "Hirad Sab",
      "Hileamlak Tesfaye",
      "Hippolyte Laurent",
      "Anam Hira",
      "Katie Hicks",
    ]);
  });

  test("the runs titled exactly hi follow the people", () => {
    expect(menu.slice(5)).toEqual(["run:hi", "run:hi"]);
  });

  test("matches inside a word are dropped", () => {
    expect(menu).not.toContain("Jithin Kumar");
    expect(menu).not.toContain("#autumn-archil");
    expect(menu).not.toContain("this is the plan");
    expect(menu).not.toContain("shipped it");
  });
});

describe("matching", () => {
  test("a typo that only matches inside a word still finds something", () => {
    expect(
      labels(ranked("ithin", { members: [person("Jithin Kumar")] }))
    ).toEqual(["Jithin Kumar"]);
  });

  test("initials and every-word prefixes match", () => {
    const members = [person("Charlie Lamb"), person("Clara Moss")];
    expect(labels(ranked("cl", { members }))).toEqual([
      "Clara Moss",
      "Charlie Lamb",
    ]);
    expect(labels(ranked("cha la", { members }))).toEqual(["Charlie Lamb"]);
  });

  test("accents, display names and email names all match", () => {
    expect(
      labels(ranked("jose", { members: [person("José Álvarez")] }))
    ).toEqual(["José Álvarez"]);
    expect(
      labels(
        ranked("mo", { members: [person("Maurice", { displayName: "Mo" })] })
      )
    ).toEqual(["Maurice"]);
    expect(
      labels(
        ranked("mchen", {
          members: [person("Maya Chen", { email: "mchen@useautumn.com" })],
        })
      )
    ).toEqual(["Maya Chen"]);
  });

  test("camel case and dashes split channel names into words", () => {
    expect(
      labels(ranked("devweb", { channels: [channel("dev-webapp")] }))
    ).toEqual(["#dev-webapp"]);
  });

  test("deleted people and archived channels never show", () => {
    expect(
      ranked("ma", {
        members: [person("Mark", { deleted: true })],
        channels: [channel("marketing", { archived: true })],
      })
    ).toEqual([]);
  });
});

describe("who will see the message", () => {
  test("channel people, channel bots, org people, bots, then external people", () => {
    const inside = [person("Ayush"), bot("atmn")];
    const members = [
      external("Ada External"),
      bot("Autumn"),
      person("Amir Org"),
      ...inside,
    ];
    expect(labels(ranked("a", { members }, { inChannel: inside }))).toEqual([
      "Ayush",
      "atmn",
      "Amir Org",
      "Autumn",
      "Ada External",
    ]);
  });

  test("an exact name beats the bands", () => {
    const samantha = person("Samantha");
    const members = [samantha, person("Sam")];
    expect(
      labels(ranked("sam", { members }, { inChannel: [samantha] }))
    ).toEqual(["Sam", "Samantha"]);
    expect(
      labels(ranked("sa", { members }, { inChannel: [samantha] }))
    ).toEqual(["Samantha", "Sam"]);
  });

  test("people outside the channel are flagged", () => {
    const inside = person("Tom Becker");
    const [first, second] = ranked(
      "t",
      { members: [inside, person("Tara Ng")] },
      { inChannel: [inside] }
    );
    expect(first?.kind === "member" && first.outside).toBe(false);
    expect(second?.kind === "member" && second.outside).toBe(true);
  });
});

describe("history and context", () => {
  const members = [person("Dana Cole"), person("Daniel Ortiz")];

  test("people you mention often come first among equal matches", () => {
    expect(labels(ranked("da", { members }))).toEqual([
      "Dana Cole",
      "Daniel Ortiz",
    ]);
    expect(
      labels(
        ranked("da", { members }, { affinity: { "member:U0DANIELORTIZ": 6 } })
      )
    ).toEqual(["Daniel Ortiz", "Dana Cole"]);
  });

  test("strong history lifts a word-start match over a stranger's prefix", () => {
    const pair = [person("Lara Stone"), person("Charlie Lamb")];
    expect(labels(ranked("la", { members: pair }))).toEqual([
      "Lara Stone",
      "Charlie Lamb",
    ]);
    expect(
      labels(
        ranked(
          "la",
          { members: pair },
          { affinity: { "member:U0CHARLIELAMB": 20 } }
        )
      )
    ).toEqual(["Charlie Lamb", "Lara Stone"]);
  });

  test("thread participants rise to the top", () => {
    expect(
      labels(ranked("da", { members }, { speakers: { "Daniel Ortiz": 1 } }))
    ).toEqual(["Daniel Ortiz", "Dana Cole"]);
  });

  test("thread speakers outweigh channel speakers", () => {
    const message = (memberId: ExternalId) =>
      ({
        author: { _tag: "Member", memberId },
      }) as Parameters<typeof speakersOf>[0][number];
    const dana = idOf("Dana Cole");
    const speakers = speakersOf([message(dana)], [message(dana)]);
    expect(speakers.get(dana)).toBe(1);
    expect(speakersOf([message(dana)], []).get(dana)).toBe(0.5);
  });

  test("history entries load into a lookup by key", () => {
    expect(
      affinityMap([{ key: "member:U0A", score: 2 }]).get("member:U0A")
    ).toBe(2);
  });
});

describe("dates", () => {
  test("newer email wins between equal title matches", () => {
    expect(
      labels(
        ranked("launch", {
          objects: [mail("Launch notes old", 30), mail("Launch notes new", 1)],
        })
      )
    ).toEqual(["Launch notes new", "Launch notes old"]);
  });

  test("the meeting closest to now wins, past or future", () => {
    expect(
      labels(
        ranked("sync", {
          objects: [event("Sync far", 20), event("Sync tomorrow", 1)],
        })
      )
    ).toEqual(["Sync tomorrow", "Sync far"]);
  });

  test("recently updated runs come first", () => {
    expect(
      labels(
        ranked("deploy", {
          runs: [run("Deploy old", 10), run("Deploy now", 0)],
        })
      )
    ).toEqual(["run:Deploy now", "run:Deploy old"]);
  });

  test("channels with recent messages rank first", () => {
    expect(
      labels(
        ranked("ops", {
          channels: [
            channel("ops-quiet", { latestMessageAt: new Date(NOW - 90 * DAY) }),
            channel("ops-busy", { latestMessageAt: new Date(NOW) }),
          ],
        })
      )
    ).toEqual(["#ops-busy", "#ops-quiet"]);
  });
});

describe("sections", () => {
  test("the section with the best match leads", () => {
    expect(
      labels(
        ranked("billing", {
          channels: [channel("billing-approvals")],
          runs: [run("Rename billing webhook")],
        })
      )
    ).toEqual(["#billing-approvals", "run:Rename billing webhook"]);
  });

  test("an exact channel beats a group that only starts the same", () => {
    expect(
      labels(
        ranked("design", {
          channels: [channel("design")],
          groups: board.usergroups.map((group) => ({
            ...group,
            disabled: false,
          })),
        })
      )
    ).toEqual(["#design", "@design-team"]);
  });

  test("broadcasts need the whole word, lead when exact and skip direct messages", () => {
    const members = [person("Hereford Jones")];
    expect(labels(ranked("her", { members }))).toEqual(["Hereford Jones"]);
    expect(labels(ranked("here", { members }))).toEqual([
      "@here",
      "Hereford Jones",
    ]);
    const dm = channel("dm", { kind: "dm" });
    expect(labels(ranked("here", { members }, { where: dm }))).toEqual([
      "Hereford Jones",
    ]);
  });

  test("@everyone is offered only in Slack's confirmed general channel", () => {
    expect(
      labels(ranked("everyone", {}, { where: channel("general") }))
    ).toEqual([]);
    const where = channel("announcements", { isGeneral: true });
    expect(labels(ranked("everyone", {}, { where }))).toEqual(["@everyone"]);
  });

  test("people lead even when a channel matches better", () => {
    expect(
      labels(
        ranked("a", {
          members: [person("alaxic smith"), person("Tanvir Ahmed")],
          channels: [channel("agents"), channel("approvals-lab")],
          runs: [run("a")],
        })
      )
    ).toEqual([
      "alaxic smith",
      "Tanvir Ahmed",
      "run:a",
      "#agents",
      "#approvals-lab",
    ]);
  });

  test("each section is capped", () => {
    const many = Array.from({ length: 10 }, (_, index) =>
      person(`Max ${String.fromCharCode(65 + index)}`)
    );
    expect(ranked("max", { members: many })).toHaveLength(6);
  });

  test("a bare @ lists recent speakers first, then recent runs, no objects", () => {
    const menu = labels(
      ranked(
        "",
        {
          members: [person("Ana"), person("Ben"), external("Cy")],
          objects: [mail("anything")],
          runs: [run("four", 3), run("one", 0), run("three", 2), run("two", 1)],
        },
        { inChannel: [person("Ana"), person("Ben")], speakers: { Ben: 1 } }
      )
    );
    expect(menu).toEqual([
      "Ben",
      "Ana",
      "Cy",
      "run:one",
      "run:two",
      "run:three",
    ]);
  });

  test("a chosen run inserts a link to it", () => {
    const [first] = ranked("billing", {
      runs: [run("Rename billing webhook")],
    });
    expect(first && suggestionToken(first)).toEqual({
      _tag: "Link",
      url: "https://www.avazal.com/w/agents?run=arun_Renamebillingwebhook",
      text: "Rename billing webhook",
    });
  });
});
