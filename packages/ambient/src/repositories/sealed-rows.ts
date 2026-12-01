import { orgScope } from "@avazal/crypto/scopes/scope";
import {
  type AnySealedTable,
  sealedTable,
} from "@avazal/crypto/sealing/sealed-table";
import { trigger } from "@avazal/db/schema";
import { PromptRefs } from "@avazal/schema/ambient/triggers/prompt";
import { TriggerConditions } from "@avazal/schema/ambient/triggers/trigger";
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
