import { AppEnvironment } from "@avazal/config";
import { Config, Effect } from "effect";

const environment = Effect.runSync(
  AppEnvironment.pipe(Config.withDefault("development"))
);
process.env.NODE_ENV = environment;

if (environment !== "production") {
  Object.assign(
    process.env,
    Effect.runSync(
      Config.all({
        BETTER_AUTH_URL: Config.string("BETTER_AUTH_URL").pipe(
          Config.withDefault("http://localhost:3005")
        ),
        AUTH_TRUSTED_ORIGINS: Config.string("AUTH_TRUSTED_ORIGINS").pipe(
          Config.withDefault("http://localhost:3005,http://localhost:3007")
        ),
        GMAIL_PUSH_AUDIENCE: Config.string("GMAIL_PUSH_AUDIENCE").pipe(
          Config.withDefault("http://127.0.0.1:3003/webhooks/gmail")
        ),
        GMAIL_PUSH_SERVICE_ACCOUNT: Config.string(
          "GMAIL_PUSH_SERVICE_ACCOUNT"
        ).pipe(
          Config.withDefault("gmail-push@avazal-dev.iam.gserviceaccount.com")
        ),
      })
    )
  );
}
