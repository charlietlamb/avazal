import { Config, Context, Layer } from "effect";

const serverConfig = Config.all({
  host: Config.string("HOST").pipe(Config.withDefault("0.0.0.0")),
  port: Config.integer("PORT").pipe(Config.withDefault(3003)),
});

export class ServerConfig extends Context.Tag("@avazal/server/ServerConfig")<
  ServerConfig,
  Config.Config.Success<typeof serverConfig>
>() {}

export const ServerConfigLive = Layer.effect(ServerConfig, serverConfig);
