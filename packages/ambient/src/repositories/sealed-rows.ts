import { orgScope } from "@avazal/crypto/scopes/scope";
import {
  type AnySealedTable,
  sealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import { trigger } from "@avazal/db/schema";
import { TriggerConditions } from "@avazal/schema/ambient/triggers/trigger";
import { PromptRefs } from "@avazal/triggers/schema/prompt";
import { Schema } from "effect";

export const SealedTriggers = sealedTable(trigger, {
  scope: ["organizationId", orgScope],
  rowId: ["id"],
  cells: {
    name: Schema.String,
    when: TriggerConditions,
    prompt: Schema.String,
    refs: PromptRefs,
  },
});

export const AmbientSealedTables: readonly AnySealedTable[] = [SealedTriggers];
