import { Unsupported } from "@avazal/schema/public/errors";
import { itemId } from "@avazal/schema/public/ids";
import type { PublicLink } from "@avazal/schema/public/links";
import { objectUrl } from "@avazal/schema/refs/parsers/avazal";
import type { WorkDocument } from "@avazal/schema/tasks/work-documents";
import { Effect } from "effect";
import { expectPrefix, expectTarget } from "../target";
import { taskOf } from "../tasks/provider";
import { call } from "../tasks/relay";
import type { LinkSource } from "./model";

const UPDATE =
  "Attached documents can't be changed. Delete the link and create it again.";

const attachment = (from: string, document: WorkDocument): PublicLink => {
  const id =
    document._tag === "Readable" ? document.node.id : document.documentId;
  return {
    id,
    url: objectUrl(id),
    source: "avazal",
    from,
    to: id,
    title: document._tag === "Readable" ? document.node.name : null,
    emoji: null,
    kind: null,
  };
};

const workOf = (from: string) =>
  Effect.gen(function* () {
    const { conversationId } = yield* expectTarget(
      from,
      ["ListItem"],
      "a Slack List task"
    );
    const { handle } = yield* taskOf(from);
    const { task } = yield* handle.read;
    if (task.work === undefined) {
      return yield* new Unsupported({
        message: `${from} has no Avazal work item to attach documents to.`,
      });
    }
    return { id: task.work.id, conversationId };
  });

const backlinks = (from: string) =>
  Effect.gen(function* () {
    yield* expectPrefix(from, ["doc"], "a document");
    const items = yield* call((api) =>
      api.workDocuments.backlinks({ path: { documentId: from as never } })
    );
    return items.map(
      (item): PublicLink => ({
        id: itemId(item.conversationId, item.listId, item.rowId),
        url: objectUrl(`tsk_${item.listId}.${item.rowId}`),
        source: "avazal",
        from,
        to: itemId(item.conversationId, item.listId, item.rowId),
        title: item.title,
        emoji: null,
        kind: null,
      })
    );
  });

export const attachments: LinkSource = {
  list: (from) =>
    from.startsWith("doc_")
      ? backlinks(from)
      : Effect.gen(function* () {
          const { id, conversationId } = yield* workOf(from);
          const documents = yield* call((api) =>
            api.workDocuments.list({
              path: { id },
              urlParams: { conversationId },
            })
          );
          return documents.map((document) => attachment(from, document));
        }),
  create: ({ from, to }) =>
    Effect.gen(function* () {
      const { id, conversationId } = yield* workOf(from);
      const documentId = yield* Effect.map(
        expectPrefix(to ?? "", ["doc"], "a document (doc_…) to attach"),
        (target) => target.id
      );
      const document = yield* call((api) =>
        api.workDocuments.link({
          path: { id },
          payload: { conversationId, documentId: documentId as never },
        })
      );
      return attachment(from, document);
    }),
  update: () => Effect.fail(new Unsupported({ message: UPDATE })),
  remove: (from, documentId) =>
    Effect.gen(function* () {
      const { id, conversationId } = yield* workOf(from);
      yield* call((api) =>
        api.workDocuments.unlink({
          path: { id, documentId: documentId as never },
          urlParams: { conversationId },
        })
      );
    }),
};
