import { ReceiptStoreLive } from "@avazal/ambient/repositories/receipt-store";
import { DraftSendLive } from "@avazal/ambient/services/assistant/draft-send";
import { Layer } from "effect";

export const BrainL3Live = DraftSendLive.pipe(Layer.provide(ReceiptStoreLive));
