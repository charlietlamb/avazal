import { lookupHash } from "@avazal/crypto/blind-index";
import type { ScopeKeys } from "@avazal/crypto/scope-keys";
import { nullable, sealedRow, sealedText } from "@avazal/crypto/sealed-column";
import {
  mailDeliveryFailure,
  mailRecipientSuppression,
} from "@avazal/db/schema";

export const failureCells = sealedRow(mailDeliveryFailure, {
  recipient: sealedText,
  diagnostic: nullable(sealedText),
});

export const suppressionCells = sealedRow(mailRecipientSuppression, {
  address: sealedText,
  reason: sealedText,
});

const hex = (lookup: Uint8Array) => Buffer.from(lookup).toString("hex");

export const failureRowId = (row: {
  readonly recipientLookup: Uint8Array;
  readonly reportMessageId: string;
}) => `${row.reportMessageId}/${hex(row.recipientLookup)}`;

export const suppressionRowId = (row: {
  readonly accountId: string;
  readonly addressLookup: Uint8Array;
}) => `${row.accountId}/${hex(row.addressLookup)}`;

export const addressLookup = (keys: ScopeKeys, address: string) =>
  lookupHash(keys, address);
