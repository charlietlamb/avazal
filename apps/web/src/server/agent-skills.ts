import { createHash } from "node:crypto";
import connectAvazal from "./markdown/connect-avazal.md?raw";

const prefix = "/.well-known/agent-skills";
const skillPath = `${prefix}/connect-avazal/SKILL.md`;
const index = JSON.stringify({
  $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
  skills: [
    {
      name: "connect-avazal",
      description:
        "Connect an MCP client or HTTP integration to an Avazal workspace with the right credentials and scopes.",
      type: "skill-md",
      url: skillPath,
      digest: `sha256:${createHash("sha256").update(connectAvazal).digest("hex")}`,
    },
  ],
});

export const agentSkillsDocuments = [
  [`${prefix}/index.json`, { body: index, type: "application/json" }],
  [skillPath, { body: connectAvazal, type: "text/markdown; charset=utf-8" }],
] as const;
