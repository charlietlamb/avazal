import { Either, Option } from "effect";
import { type AgentScope, allows } from "../agents/agent-scopes";
import {
  agentOperations,
  type ObjectSchema,
  once,
  operationNamed,
  type PublicOperation,
} from "./catalog";
import {
  compact,
  compactSchema,
  fieldsOf,
  isJson,
  type Json,
  mergeSchemas,
} from "./json-schema-compact";
import {
  MCP_TOOLS,
  type McpTool,
  SUMMARISED_DEFINITIONS,
  type ToolAction,
} from "./mcp-tools";
import type { Risk } from "./risk";

export interface ResolvedAction {
  readonly action: ToolAction;
  readonly name: string;
  readonly operation: PublicOperation;
  readonly tool: McpTool;
}

export interface ToolDefinition {
  readonly actions: readonly ResolvedAction[];
  readonly askFirst: boolean;
  readonly description: string;
  readonly inputSchema: ObjectSchema;
  readonly name: string;
  readonly risk: Risk;
  readonly title: string;
}

interface Field {
  readonly field: string;
  readonly required: boolean;
  readonly schema: Json;
}

const RISK_ORDER: readonly Risk[] = ["read", "inApp", "outward"];

const AGENT = once(() => new Set(agentOperations().map(({ name }) => name)));

export const toolActions = once((): readonly ResolvedAction[] =>
  MCP_TOOLS.flatMap((tool) =>
    Object.entries(tool.actions).map(([name, action]) => ({
      tool,
      name,
      action,
      operation: Option.getOrThrowWith(
        operationNamed(action.operation),
        () => new Error(`${tool.name}.${name}: no ${action.operation}`)
      ),
    }))
  )
);

const byOperation = once(
  () => new Map(toolActions().map((entry) => [entry.operation.name, entry]))
);

export const toolCallOf = (operation: string) =>
  Option.fromNullable(byOperation().get(operation));

export const mentionOf = ({ tool, name }: ResolvedAction) =>
  Object.keys(tool.actions).length === 1
    ? tool.name
    : `${tool.name} (${tool.key} ${name})`;

const MENTION = once(
  () =>
    new RegExp(
      `\\b(${[...byOperation().keys()]
        .toSorted((a, b) => b.length - a.length)
        .join("|")})\\b`,
      "g"
    )
);

/* Operation names in descriptions, errors and prompts read as the tool and action that reach them. */
export const asToolMentions = (text: string) =>
  text.replace(MENTION(), (name) => {
    const entry = byOperation().get(name);
    return entry === undefined ? name : mentionOf(entry);
  });

const renamed = (action: ToolAction, field: string) =>
  Object.entries(action.rename ?? {}).find(([, to]) => to === field)?.[0] ??
  field;

const exposedFields = ({ action, operation }: ResolvedAction): Field[] => {
  const { $defs: _defs, ...root } = operation.inputSchema;
  if (action.as !== undefined) {
    return [{ field: action.as, schema: compact(root), required: true }];
  }
  const { properties, required } = fieldsOf(operation.inputSchema);
  return Object.entries(properties)
    .filter(([field]) => !action.omit?.includes(field))
    .map(([field, schema]) => ({
      field: renamed(action, field),
      schema: isJson(schema) ? compact(schema) : {},
      required: required.includes(field),
    }));
};

const keyDescription = (actions: readonly ResolvedAction[]) =>
  actions
    .map((entry) => {
      const needs = exposedFields(entry)
        .filter(({ required }) => required)
        .map(({ field }) => field);
      return `${entry.name}: ${entry.action.description}${needs.length === 0 || needs.join() === "id" ? "" : ` (needs ${needs.join(", ")})`}`;
    })
    .join("; ");

/* Which actions a field belongs to: none named when all use it, the exceptions when most do. */
const usedFor = (
  actions: readonly ResolvedAction[],
  usedBy: readonly string[]
) => {
  const others = actions
    .map(({ name }) => name)
    .filter((name) => !usedBy.includes(name));
  if (others.length === 0) {
    return;
  }
  return others.length < usedBy.length
    ? `not ${others.join(", ")}`
    : usedBy.join(", ");
};

const propertiesOf = (actions: readonly ResolvedAction[], defs: Json) => {
  const fields = new Map<string, { schemas: Json[]; usedBy: string[] }>();
  for (const entry of actions) {
    for (const { field, schema } of exposedFields(entry)) {
      const current = fields.get(field) ?? { schemas: [], usedBy: [] };
      fields.set(field, {
        schemas: [...current.schemas, schema],
        usedBy: [...current.usedBy, entry.name],
      });
    }
  }
  return Object.fromEntries(
    [...fields].map(([field, { schemas, usedBy }]) => {
      const merged = mergeSchemas(schemas, defs);
      const scope = usedFor(actions, usedBy);
      return [
        field,
        scope === undefined
          ? merged
          : {
              ...merged,
              description: [scope, merged.description]
                .filter(Boolean)
                .join(": "),
            },
      ];
    })
  );
};

const choosesAction = (tool: McpTool, actions: readonly ResolvedAction[]) =>
  !(actions.length === 1 && tool.default !== undefined);

const schemaOf = (
  tool: McpTool,
  actions: readonly ResolvedAction[]
): ObjectSchema => {
  const defs = Object.assign(
    {},
    ...actions.map(({ operation }) => operation.inputSchema.$defs ?? {}),
    SUMMARISED_DEFINITIONS
  ) as Json;
  const key = choosesAction(tool, actions)
    ? {
        [tool.key]: {
          type: "string",
          enum: actions.map(({ name }) => name),
          description: keyDescription(actions),
          ...(tool.default === undefined ? {} : { default: tool.default }),
        },
      }
    : {};
  const schema = compactSchema(
    {
      type: "object",
      properties: { ...key, ...propertiesOf(actions, defs) },
      ...(tool.default === undefined ? { required: [tool.key] } : {}),
    },
    defs
  );
  return JSON.parse(asToolMentions(JSON.stringify(schema)));
};

const definitionOf = (
  tool: McpTool,
  actions: readonly ResolvedAction[]
): ToolDefinition => ({
  name: tool.name,
  title: tool.title,
  description: asToolMentions(
    choosesAction(tool, actions)
      ? tool.description
      : `${tool.description} ${actions[0]?.action.description ?? ""}.`
  ),
  inputSchema: schemaOf(tool, actions),
  actions,
  risk:
    RISK_ORDER.findLast((risk) =>
      actions.some(({ operation }) => operation.risk === risk)
    ) ?? "read",
  askFirst: actions.some(({ operation }) => operation.askFirst),
});

const toolsWhere = (keep: (operation: PublicOperation) => boolean) =>
  MCP_TOOLS.flatMap((tool) => {
    const actions = toolActions().filter(
      (entry) =>
        entry.tool === tool &&
        AGENT().has(entry.operation.name) &&
        keep(entry.operation)
    );
    return actions.length === 0 ? [] : [definitionOf(tool, actions)];
  });

/* A key sees a tool when it may call one of its actions, and only those actions and their fields. */
export const mcpTools = (scopes: readonly AgentScope[]) =>
  toolsWhere(({ scope }) => allows(scopes, scope));

export const allMcpTools = once(() => toolsWhere(() => true));

export interface OperationCall {
  readonly input: Json;
  readonly operation: PublicOperation;
}

/* Turns a tool call into the one operation it names, or says how to fix the input. */
export const operationCall = (
  tool: ToolDefinition,
  args: Readonly<Record<string, unknown>>
): Either.Either<OperationCall, string> => {
  const [first] = tool.actions;
  const key = first?.tool.key ?? "action";
  const { [key]: chosen = first?.tool.default, ...given } = args;
  const entry = tool.actions.find(({ name }) => name === chosen);
  if (entry === undefined) {
    return Either.left(
      `${tool.name} needs ${key}, one of: ${tool.actions.map(({ name }) => name).join(", ")}.`
    );
  }
  const accepted = exposedFields(entry).map(({ field }) => field);
  const unknown = Object.keys(given).filter(
    (field) => !accepted.includes(field)
  );
  if (unknown.length > 0) {
    return Either.left(
      `${tool.name} with ${key} ${entry.name} doesn't take ${unknown.join(", ")}. It takes: ${accepted.join(", ") || "nothing"}.`
    );
  }
  const { as, rename = {} } = entry.action;
  return Either.right({
    operation: entry.operation,
    input:
      as === undefined
        ? Object.fromEntries(
            Object.entries(given).map(([field, value]) => [
              rename[field] ?? field,
              value,
            ])
          )
        : ((given[as] ?? {}) as Json),
  });
};

/* The tool call that runs an operation with this input, the inverse of operationCall. */
export const toolCallFor = (operation: string, input: Json) =>
  Option.map(toolCallOf(operation), ({ tool, name, action }) => ({
    name: tool.name,
    arguments: {
      [tool.key]: name,
      ...(action.as === undefined
        ? Object.fromEntries(
            Object.entries(input).map(([field, value]) => [
              renamed(action, field),
              value,
            ])
          )
        : { [action.as]: input }),
    },
  }));

const listedActions = (tool: McpTool, schema: ObjectSchema) => {
  const key = schema.properties?.[tool.key];
  if (!isJson(key)) {
    return [tool.default];
  }
  return Array.isArray(key.enum) ? key.enum : [key.const];
};

/* The operations a tools/list entry exposes, read from its action or type field. */
export const operationsListed = (listed: {
  readonly inputSchema: ObjectSchema;
  readonly name: string;
}) => {
  const actions = toolActions().filter(({ tool }) => tool.name === listed.name);
  const names = actions[0]
    ? listedActions(actions[0].tool, listed.inputSchema)
    : [];
  return actions
    .filter(({ name }) => names.includes(name))
    .map(({ operation }) => operation.name);
};
