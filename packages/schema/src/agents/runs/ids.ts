import { PrefixedId } from "../../ids/prefixed-id";

export const AgentRunId = PrefixedId("arun_", "AgentRunId");
export type AgentRunId = typeof AgentRunId.Type;

export const AgentCredentialId = PrefixedId("acred_", "AgentCredentialId");
export type AgentCredentialId = typeof AgentCredentialId.Type;

export const AskId = PrefixedId("aask_", "AskId");
export type AskId = typeof AskId.Type;
