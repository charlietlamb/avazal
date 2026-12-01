import {
  API_KEY_ENV,
  API_ORIGIN,
  API_URL_ENV,
} from "@avazal/schema/public/endpoints";
import { Config } from "effect";

const CliUrl = Config.string(API_URL_ENV).pipe(Config.withDefault(API_ORIGIN));

export const CliConfig = Config.all({
  url: CliUrl,
  key: Config.redacted(API_KEY_ENV),
});
