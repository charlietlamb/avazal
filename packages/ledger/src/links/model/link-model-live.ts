import { Context, Effect, Layer, ParseResult, Schema } from "effect";
import { Text } from "../../schema/text";
import { byVersion } from "../current-view";
import invocations from "./invocations.json";
import { LinkModel } from "./link-model";
import { LinkModelRejected } from "./model-errors";
import { populationHash } from "./population";
import type { GateReceipt } from "./rule";
import { seed } from "./seed";

const Invocation = Schema.Struct({ run: Text(80), resultHash: Text(64) });
const InvocationLog = Schema.Array(Invocation);

interface LoadedModel {
  readonly model: LinkModel;
  readonly populationHash: string;
}

export class CurrentLinkModel extends Context.Tag(
  "@avazal/ledger/CurrentLinkModel"
)<CurrentLinkModel, LoadedModel>() {}

const receiptProblem = (
  model: LinkModel,
  hash: string,
  logged: ReadonlySet<string>,
  receipt: GateReceipt
) => {
  if (receipt.populationHash !== hash) {
    return `${receipt.rule} carries a receipt for another population`;
  }
  if (byVersion(receipt.modelVersion, model.version) >= 0) {
    return `${receipt.rule} carries a receipt from version ${receipt.modelVersion}, not an earlier one`;
  }
  return logged.has(`${receipt.run}:${receipt.resultHash}`)
    ? undefined
    : `${receipt.rule} carries a receipt whose run is not in the invocation log`;
};

const rejected = (version: string) => (reason: string) =>
  new LinkModelRejected({ version, reason });

export const loadLinkModel = (input: unknown, log: unknown) =>
  Effect.gen(function* () {
    const model = yield* Schema.decodeUnknown(LinkModel)(input).pipe(
      Effect.mapError((error) =>
        rejected("unknown")(ParseResult.TreeFormatter.formatErrorSync(error))
      )
    );
    const entries = yield* Schema.decodeUnknown(InvocationLog)(log).pipe(
      Effect.mapError(() =>
        rejected(model.version)("Unreadable invocation log")
      )
    );
    const logged = new Set(
      entries.map((entry) => `${entry.run}:${entry.resultHash}`)
    );
    const hash = populationHash(model);
    const problem = model.rules
      .flatMap((rule) => rule.receipts ?? [])
      .map((receipt) => receiptProblem(model, hash, logged, receipt))
      .find((found) => found !== undefined);
    if (problem !== undefined) {
      return yield* Effect.fail(rejected(model.version)(problem));
    }
    return { model, populationHash: hash } satisfies LoadedModel;
  }).pipe(Effect.withSpan("LinkModel.load"));

export const linkModelLayer = (input: unknown, log: unknown) =>
  Layer.effect(
    CurrentLinkModel,
    loadLinkModel(input, log).pipe(
      Effect.tapError((error) => Effect.logError("link model rejected", error))
    )
  );

export const LinkModelLive = linkModelLayer(seed, invocations);
