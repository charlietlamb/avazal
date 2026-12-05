import { syntheticCorpus } from "../synthetic/corpus";
import { release } from "./release";
import type { SourceMessage } from "./rows";
import { makeScrubber } from "./scrub";

const SALT = "drop-rate-recipe";

interface SlackData {
  readonly channel: string;
  readonly channelId: string;
  readonly threadTs?: string;
  readonly ts: string;
}

export const syntheticDropRate = () => {
  const corpus = syntheticCorpus();
  const slack = corpus.events.flatMap(({ input }) =>
    input.type.startsWith("slack.message.")
      ? [{ input, data: input.data as unknown as SlackData }]
      : []
  );
  const names = new Map(
    slack.map(({ data }) => [data.channelId, data.channel])
  );
  const scrubber = makeScrubber({
    channels: [...names].map(([id, name]) => ({ id, name, shared: false })),
    companies: [],
    people: [],
    salt: SALT,
  });
  const messages: SourceMessage[] = slack.map(({ input, data }) => ({
    appExternalId: null,
    authorExternalId: input.actor?.split(":").at(-1) ?? null,
    content: {
      blocks: [
        {
          _tag: "Section",
          inlines: [{ _tag: "Text", text: input.text ?? "" }],
        },
      ],
    },
    conversationId: data.channelId,
    externalId: data.ts,
    threadRootId: data.threadTs ?? null,
  }));
  const { droppedByReleaseCheck, exported, skipped, slices } = release({
    channelOf: new Map(
      [...names.keys()].map((id) => [id, scrubber.channelOf(id)])
    ),
    kindOf: new Map(),
    messages,
    scrubber,
    sensitive: {
      channels: [...names.values()],
      people: [],
      places: [],
      stamps: new Set(),
    },
  });
  const kept = new Set(exported.map(({ channel, ts }) => `${channel} ${ts}`));
  const placeOf = new Map(
    slack.map(({ input, data }) => [
      input.idempotencyKey,
      `${scrubber.channelOf(data.channelId)} ${data.ts}`,
    ])
  );
  const goldSources = [
    ...new Set(corpus.links.map(({ from }) => placeOf.get(from))),
  ].filter((place) => place !== undefined);
  return {
    corpus: { events: corpus.events.length, slackMessages: messages.length },
    skipped,
    droppedByReleaseCheck,
    slices,
    goldSources: {
      read: goldSources.length,
      lost: goldSources.filter((place) => !kept.has(place)).length,
    },
  };
};

if (import.meta.main) {
  console.log(JSON.stringify(syntheticDropRate(), null, 2));
}
