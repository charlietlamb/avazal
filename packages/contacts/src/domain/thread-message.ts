import {
  parseAddress,
  parseAddressList,
} from "@avazal/schema/mail/sending/recipient";
import type { ThreadMessage } from "./interaction";

export interface StoredMail extends ThreadMessage {
  readonly bulk: boolean;
  readonly names: ReadonlyMap<string, string>;
}

export const toStoredMail = (row: {
  readonly at: Date;
  readonly ccAddress: string;
  readonly fromAddress: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly id: string;
  readonly threadId: string;
  readonly toAddress: string;
}): StoredMail => {
  const parties = [
    parseAddress(row.fromAddress),
    ...parseAddressList(`${row.toAddress},${row.ccAddress}`),
  ];
  return {
    id: row.id,
    threadId: row.threadId,
    at: row.at,
    from: parseAddress(row.fromAddress).email,
    recipients: parties.slice(1).map((party) => party.email),
    bulk: row.headers["list-unsubscribe"] !== undefined,
    names: new Map(
      parties.flatMap((p) => (p.name ? [[p.email, p.name] as const] : []))
    ),
  };
};
