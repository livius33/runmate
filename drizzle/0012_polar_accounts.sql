CREATE TABLE IF NOT EXISTS "polar_accounts" (
	"user_id" text PRIMARY KEY NOT NULL,
	"polar_user_id" text NOT NULL,
	"token_enc" text NOT NULL,
	"token_expires_at" integer,
	"synced_at" integer,
	"consented_at" integer,
	"error_code" text,
	"error_at" integer,
	"updated_at" integer DEFAULT floor(extract(epoch from now()))::integer NOT NULL
);
