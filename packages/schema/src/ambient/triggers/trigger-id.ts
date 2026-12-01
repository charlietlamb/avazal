import { PrefixedId } from "../../ids/prefixed-id";

export const TriggerId = PrefixedId("trg_", "TriggerId", "Trigger");
export type TriggerId = typeof TriggerId.Type;
