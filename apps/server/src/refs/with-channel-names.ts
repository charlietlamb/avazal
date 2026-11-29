import type { FileNode } from "@avazal/schema/documents/documents";
import type { Member } from "@avazal/schema/principal";
import { ObjectRefs } from "@avazal/schema/refs/object-refs";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import { Effect } from "effect";

export const withChannelNames =
  (member: Member) =>
  (
    nodes: readonly FileNode[]
  ): Effect.Effect<readonly FileNode[], never, ObjectRefs> => {
    const ids = [
      ...new Set(nodes.flatMap((node) => node.source?.conversationId ?? [])),
    ];
    return ids.length === 0
      ? Effect.succeed(nodes)
      : Effect.gen(function* () {
          const found = yield* (yield* ObjectRefs).resolve(
            member,
            ids.map((id) => objectUrl(id))
          );
          const channels = new Map(
            [...found.values()].flatMap((summary) =>
              summary._tag === "Conversation"
                ? [[summary.id, { name: summary.title, kind: summary.kind }]]
                : []
            )
          );
          return nodes.map(({ source, ...node }) =>
            source === undefined
              ? node
              : {
                  ...node,
                  source: {
                    ...source,
                    channel:
                      source.conversationId === null
                        ? null
                        : (channels.get(source.conversationId) ?? null),
                  },
                }
          );
        }).pipe(Effect.withSpan("Documents.channelNames"));
  };
