UPDATE "apikey" SET "expires_at" = now() + interval '365 days' WHERE "expires_at" IS NULL;
