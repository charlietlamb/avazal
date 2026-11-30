import { Database } from "@avazal/db/client";
import { mailThread } from "@avazal/db/schema";
import { alias } from "drizzle-orm/pg-core";
import { Effect } from "effect";
import { accountPolicy } from "./account-policy";

export const mailThreadPolicy = Effect.map(Database, (db) =>
  accountPolicy<"MailThread">(db, alias(mailThread, "access_mail_thread"))
);
