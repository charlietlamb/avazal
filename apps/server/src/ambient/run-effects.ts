import { RunEffects } from "@avazal/agents/services/run-undo";
import { AmbientEffects } from "@avazal/ambient/services/ambient-effects";
import { NotUndoable } from "@avazal/schema/agents/runs/decisions-api";
import { ReceiptId } from "@avazal/schema/ambient/effects";
import { Effect, Layer, Option, Schema } from "effect";
import { AMBIENT_TOOLS } from "./ambient-tools";

const decodeReceipt = Schema.decodeUnknownOption(ReceiptId);

const notUndoable = (message: string) => new NotUndoable({ message });

export const RunEffectsLive = Layer.effect(
  RunEffects,
  Effect.map(AmbientEffects, (effects) =>
    RunEffects.of({
      revert: (member, token) =>
        Option.match(
          Option.filter(decodeReceipt(token.ref), () =>
            AMBIENT_TOOLS.has(token.tool)
          ),
          {
            onNone: () =>
              Effect.fail(notUndoable("Avazal can't undo this step.")),
            onSome: (id) =>
              Effect.mapError(effects.undo(member, id), ({ message }) =>
                notUndoable(message)
              ),
          }
        ).pipe(Effect.withSpan("RunEffects.revert")),
    })
  )
);
