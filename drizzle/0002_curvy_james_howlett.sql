CREATE TABLE "usage_periods" (
	"user_id" text NOT NULL,
	"period_start" timestamp with time zone NOT NULL,
	"period_end" timestamp with time zone NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"ai_cost_micros" integer DEFAULT 0 NOT NULL,
	"sandbox_seconds" integer DEFAULT 0 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "usage_periods_user_id_period_start_pk" PRIMARY KEY("user_id","period_start")
);
--> statement-breakpoint
ALTER TABLE "bots" ADD COLUMN "sandbox_last_active_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "usage_periods_period_end_idx" ON "usage_periods" USING btree ("period_end");