import { Context } from "effect";
import type { Risk } from "./risk";

export class RequiredRisk extends Context.Tag("@avazal/agent-api/RequiredRisk")<
  RequiredRisk,
  Risk
>() {}

export class AskFirst extends Context.Tag("@avazal/agent-api/AskFirst")<
  AskFirst,
  boolean
>() {}

export class AskFirstWhen extends Context.Tag("@avazal/agent-api/AskFirstWhen")<
  AskFirstWhen,
  string | null
>() {}

export class InAppWhen extends Context.Tag("@avazal/agent-api/InAppWhen")<
  InAppWhen,
  string | null
>() {}

export class PersonOnly extends Context.Tag("@avazal/agent-api/PersonOnly")<
  PersonOnly,
  boolean
>() {}

export class ResourceKind extends Context.Tag("@avazal/agent-api/ResourceKind")<
  ResourceKind,
  string | null
>() {}

export class Paginated extends Context.Tag("@avazal/agent-api/Paginated")<
  Paginated,
  boolean
>() {}
