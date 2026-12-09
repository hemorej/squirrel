CREATE TABLE "alert_rules" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "alert_rules_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"bucket_id" bigint NOT NULL,
	"kind" text NOT NULL,
	"percent" integer NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	CONSTRAINT "alert_rules_bucketId_kind_percent_unique" UNIQUE("bucket_id","kind","percent"),
	CONSTRAINT "alert_rules_kind" CHECK ("alert_rules"."kind" in ('threshold','pace','milestone','behind')),
	CONSTRAINT "alert_rules_percent" CHECK ("alert_rules"."percent" > 0)
);
--> statement-breakpoint
CREATE TABLE "alerts_sent" (
	"rule_id" bigint NOT NULL,
	"period_start" date NOT NULL,
	"sent_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "alerts_sent_rule_id_period_start_pk" PRIMARY KEY("rule_id","period_start")
);
--> statement-breakpoint
CREATE TABLE "allocations" (
	"bucket_id" bigint NOT NULL,
	"effective_from" date NOT NULL,
	"amount_cents" bigint NOT NULL,
	CONSTRAINT "allocations_bucket_id_effective_from_pk" PRIMARY KEY("bucket_id","effective_from"),
	CONSTRAINT "allocations_amount" CHECK ("allocations"."amount_cents" >= 0)
);
--> statement-breakpoint
CREATE TABLE "buckets" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "buckets_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"name" text NOT NULL,
	"description" text,
	"kind" text NOT NULL,
	"period" text,
	"starts_on" date NOT NULL,
	"is_fallback" boolean DEFAULT false NOT NULL,
	"archived_at" timestamp with time zone,
	CONSTRAINT "buckets_name_unique" UNIQUE("name"),
	CONSTRAINT "buckets_kind" CHECK ("buckets"."kind" in ('spend','savings')),
	CONSTRAINT "buckets_period" CHECK ("buckets"."period" in ('monthly','yearly')),
	CONSTRAINT "buckets_shape" CHECK (
    ("buckets"."kind" = 'spend' and ("buckets"."period" is not null or "buckets"."is_fallback"))
    or ("buckets"."kind" = 'savings' and "buckets"."period" is not null and "buckets"."period" = 'yearly' and not "buckets"."is_fallback"))
);
--> statement-breakpoint
CREATE TABLE "entries" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "entries_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"bucket_id" bigint NOT NULL,
	"subcategory_id" bigint,
	"message_id" bigint,
	"type" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"occurred_on" date NOT NULL,
	"merchant" text,
	"note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone,
	CONSTRAINT "entries_type" CHECK ("entries"."type" in ('expense','refund','contribution','withdrawal')),
	CONSTRAINT "entries_amount" CHECK ("entries"."amount_cents" > 0)
);
--> statement-breakpoint
CREATE TABLE "merchant_rules" (
	"merchant_key" text PRIMARY KEY NOT NULL,
	"bucket_id" bigint NOT NULL,
	"subcategory_id" bigint,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "messages_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"client_id" uuid NOT NULL,
	"body" text NOT NULL,
	"status" text NOT NULL,
	"reply" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "messages_clientId_unique" UNIQUE("client_id"),
	CONSTRAINT "messages_status" CHECK ("messages"."status" in ('pending','recorded','clarify','failed'))
);
--> statement-breakpoint
CREATE TABLE "passkeys" (
	"credential_id" text PRIMARY KEY NOT NULL,
	"public_key" text NOT NULL,
	"counter" bigint DEFAULT 0 NOT NULL,
	"backed_up" boolean DEFAULT false NOT NULL,
	"transports" text[],
	"label" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "push_subscriptions" (
	"endpoint" text PRIMARY KEY NOT NULL,
	"p256dh" text NOT NULL,
	"auth" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "subcategories" (
	"id" bigint PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "subcategories_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1),
	"bucket_id" bigint NOT NULL,
	"name" text NOT NULL,
	"description" text,
	"archived_at" timestamp with time zone,
	CONSTRAINT "subcategories_bucketId_name_unique" UNIQUE("bucket_id","name"),
	CONSTRAINT "subcategories_id_bucket" UNIQUE("id","bucket_id")
);
--> statement-breakpoint
ALTER TABLE "alert_rules" ADD CONSTRAINT "alert_rules_bucket_id_buckets_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."buckets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "alerts_sent" ADD CONSTRAINT "alerts_sent_rule_id_alert_rules_id_fk" FOREIGN KEY ("rule_id") REFERENCES "public"."alert_rules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "allocations" ADD CONSTRAINT "allocations_bucket_id_buckets_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."buckets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_bucket_id_buckets_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."buckets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_message_id_messages_id_fk" FOREIGN KEY ("message_id") REFERENCES "public"."messages"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "entries" ADD CONSTRAINT "entries_subcategory_id_bucket_id_subcategories_id_bucket_id_fk" FOREIGN KEY ("subcategory_id","bucket_id") REFERENCES "public"."subcategories"("id","bucket_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_rules" ADD CONSTRAINT "merchant_rules_bucket_id_buckets_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."buckets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "merchant_rules" ADD CONSTRAINT "merchant_rules_subcategory_id_bucket_id_subcategories_id_bucket_id_fk" FOREIGN KEY ("subcategory_id","bucket_id") REFERENCES "public"."subcategories"("id","bucket_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "subcategories" ADD CONSTRAINT "subcategories_bucket_id_buckets_id_fk" FOREIGN KEY ("bucket_id") REFERENCES "public"."buckets"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "one_fallback" ON "buckets" USING btree ("is_fallback") WHERE "buckets"."is_fallback";--> statement-breakpoint
CREATE INDEX "entries_bucket_date" ON "entries" USING btree ("bucket_id","occurred_on") WHERE "entries"."deleted_at" is null;