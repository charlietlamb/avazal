import { createContext } from "react";
import type { PendingUpload } from "@/mail/compose/compose-attachments";
import { NO_TYPED, type TypedRecipients } from "@/mail/compose/compose-send";

export interface ComposeSeed {
  readonly typed: TypedRecipients;
  readonly uploads: readonly PendingUpload[];
}

export const NO_COMPOSE_SEED: ComposeSeed = { typed: NO_TYPED, uploads: [] };

export const ComposeSeedContext = createContext<ComposeSeed>(NO_COMPOSE_SEED);
