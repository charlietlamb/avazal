import { Config } from "effect";

export const CliUrl = Config.string("AVAZAL_URL").pipe(
  Config.withDefault("https://api.avazal.com")
);

export const CliConfig = Config.all({
  url: CliUrl,
  key: Config.redacted("AVAZAL_API_KEY"),
});
