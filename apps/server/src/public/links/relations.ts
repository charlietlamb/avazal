import { Unsupported } from "@avazal/schema/public/errors";
import { Effect } from "effect";
import { linksCreate } from "../../ambient/ambient-tools";
import { applyAmbient } from "../../ambient/apply-tool";
import { call } from "../tasks/relay";
import type { LinkSource } from "./model";

const NO_LISTING =
  "Relations can't be listed or changed. Delete one with the id links_create returned.";

export const relations: LinkSource = {
  list: () => Effect.fail(new Unsupported({ message: NO_LISTING })),
  update: () => Effect.fail(new Unsupported({ message: NO_LISTING })),
  create: (request) =>
    Effect.map(applyAmbient(linksCreate, request), ({ undo }) => ({
      id: undo.ref,
      url: null,
      source: "avazal" as const,
      from: request.from,
      to: request.to ?? null,
      title: null,
      emoji: null,
      kind: request.kind ?? "about",
    })),
  remove: (_from, receiptId) =>
    Effect.asVoid(
      call((api) =>
        api.ambient.undo({ path: { receiptId: receiptId as never } })
      )
    ),
};
