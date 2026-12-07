import { Effect, Schema } from "effect";
import { authored, clip } from "./authored";
import {
  actorKey,
  commitSubject,
  deploymentSubject,
  drafted,
  type Mapper,
  occurred,
} from "./drafted";
import { DeploymentPayload, DeploymentStatusPayload } from "./github-payloads";

type Deployed = typeof DeploymentStatusPayload.Type;

const PRODUCTION = /^prod(uction)?(?![a-z])/i;

const isProduction = (
  { production_environment, transient_environment }: Deployed["deployment"],
  environment: string
) =>
  transient_environment !== true &&
  (production_environment ?? PRODUCTION.test(environment));

const deployed = (
  { deployment, deployment_status: status, repository, sender }: Deployed,
  state: string
) => {
  const repo = repository.full_name;
  const environment = status.environment ?? deployment.environment;
  const kind = isProduction(deployment, environment) ? "deployment" : "preview";
  return drafted(`deployment:${repo}:${deployment.id}:${state}`, {
    type: `github.${kind}.${state}`,
    subject: deploymentSubject(repo, deployment.id),
    actor: actorKey(sender),
    ...(status.target_url ? { url: status.target_url } : {}),
    ...occurred(status.created_at),
    refs: [{ to: commitSubject(repo, deployment.sha), rel: "ships" }],
    ...authored(
      sender,
      {
        owner: {
          "data.repo": repo,
          "data.repositoryId":
            repository.id === undefined ? undefined : String(repository.id),
          "data.sha": deployment.sha,
          "data.branch": deployment.ref,
          "data.environment": environment,
          "data.state": state,
          "data.deploymentId": deployment.id,
        },
        human: { text: clip(65_536)(status.description) },
      },
      `Deployment to ${environment}: ${state}`.slice(0, 300)
    ),
  });
};

export const deploymentStatus: Mapper = ({ body }) =>
  Effect.map(Schema.decodeUnknown(DeploymentStatusPayload)(body), (payload) => [
    deployed(payload, payload.deployment_status.state),
  ]);

export const deployment: Mapper = ({ body }) =>
  Effect.map(Schema.decodeUnknown(DeploymentPayload)(body), (payload) => [
    deployed(
      {
        ...payload,
        deployment_status: {
          state: "created",
          description: payload.deployment.description,
          created_at: payload.deployment.created_at,
        },
      },
      "created"
    ),
  ]);
