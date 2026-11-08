import type { MessagePart } from "@avazal/gmail/transport/wire";
import type { Gap, SenderOverride } from "@avazal/schema/mail/ai";
import type { Duration } from "effect";
import type { InlineImage } from "./mime";

export interface Person {
  readonly email: string;
  readonly name: string;
}

export const person = (name: string, email: string): Person => ({
  name,
  email,
});

export type SeedLabel = "Investors" | "Customers" | "Intros";

export type Triage = "needs_reply" | "other" | "automated";

interface SeedMime {
  readonly images?: readonly InlineImage[];
  readonly payload: MessagePart;
  readonly snippet: string;
}

interface SeedEnvelope {
  readonly ago: Duration.DurationInput;
  readonly cc?: readonly Person[];
  readonly from: Person;
  readonly to: readonly Person[];
  readonly unread?: boolean;
}

export type SeedMessage = SeedEnvelope &
  (
    | { readonly mime?: undefined; readonly text: string }
    | { readonly mime: SeedMime; readonly text?: undefined }
  );

export type SeedDraft =
  | {
      readonly _tag: "Ready";
      readonly body: string;
      readonly gaps?: readonly Gap[];
    }
  | { readonly _tag: "Stale"; readonly body: string }
  | { readonly _tag: "Failed"; readonly reason: string };

export interface SeedThread {
  readonly archived?: boolean;
  readonly draft?: SeedDraft;
  readonly headers?: Readonly<Record<string, string>>;
  readonly labels?: readonly SeedLabel[];
  readonly messages: readonly SeedMessage[];
  readonly spam?: boolean;
  readonly subject: string;
  readonly triage: Triage;
}

interface SeedSenderOverride {
  readonly action: SenderOverride;
  readonly email: string;
}

export interface SeedCompose {
  readonly body: string;
  readonly subject: string;
  readonly to: readonly Person[];
}

export interface SeedCases {
  readonly compose: readonly SeedCompose[];
  readonly senderOverrides: readonly SeedSenderOverride[];
  readonly threads: readonly SeedThread[];
}
