CREATE TYPE "public"."alert_category" AS ENUM('plumbing', 'electrical', 'hvac', 'furniture', 'other');--> statement-breakpoint
CREATE TYPE "public"."alert_priority" AS ENUM('low', 'medium', 'high', 'critical');--> statement-breakpoint
CREATE TYPE "public"."alert_status" AS ENUM('open', 'in_progress', 'resolved');--> statement-breakpoint
CREATE TYPE "public"."audit_action" AS ENUM('worker_assigned', 'worker_transferred_out', 'worker_transferred_in', 'worker_checked_out', 'bed_status_changed', 'alert_created', 'alert_status_changed', 'document_uploaded', 'document_deleted', 'workers_imported');--> statement-breakpoint
CREATE TYPE "public"."bed_status" AS ENUM('available', 'occupied', 'maintenance', 'reserved');--> statement-breakpoint
CREATE TYPE "public"."camp_status" AS ENUM('active', 'inactive');--> statement-breakpoint
CREATE TYPE "public"."document_type" AS ENUM('passport', 'visa', 'national_id', 'work_permit', 'medical', 'other');--> statement-breakpoint
CREATE TYPE "public"."notification_channel" AS ENUM('email', 'whatsapp', 'console');--> statement-breakpoint
CREATE TYPE "public"."notification_kind" AS ENUM('critical_alert', 'overdue_alert');--> statement-breakpoint
CREATE TYPE "public"."notification_status" AS ENUM('sent', 'failed', 'skipped');--> statement-breakpoint
CREATE TYPE "public"."room_status" AS ENUM('active', 'maintenance');--> statement-breakpoint
CREATE TYPE "public"."stay_end_reason" AS ENUM('transferred', 'checked_out');--> statement-breakpoint
CREATE TYPE "public"."user_role" AS ENUM('admin', 'camp_manager', 'maintenance');--> statement-breakpoint
CREATE TYPE "public"."worker_status" AS ENUM('active', 'on_leave', 'transferred', 'checked_out');--> statement-breakpoint
CREATE TABLE "app_users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"auth_user_id" uuid,
	"email" varchar(254) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"role" "user_role" NOT NULL,
	"camp_id" uuid,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "beds" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"camp_id" uuid NOT NULL,
	"room_id" uuid NOT NULL,
	"bed_code" varchar(32) NOT NULL,
	"status" "bed_status" DEFAULT 'available' NOT NULL,
	"notes" text
);
--> statement-breakpoint
CREATE TABLE "camp_audit_logs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"camp_id" uuid NOT NULL,
	"action_type" "audit_action" NOT NULL,
	"summary" text NOT NULL,
	"actor" varchar(200),
	"worker_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "camps" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" varchar(120) NOT NULL,
	"code" varchar(24) NOT NULL,
	"location" varchar(200) NOT NULL,
	"timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"capacity_beds" integer DEFAULT 0 NOT NULL,
	"status" "camp_status" DEFAULT 'active' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "camps_capacity_non_negative" CHECK ("camps"."capacity_beds" >= 0)
);
--> statement-breakpoint
CREATE TABLE "notification_log" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"alert_id" uuid,
	"kind" "notification_kind" NOT NULL,
	"channel" "notification_channel" NOT NULL,
	"recipient" varchar(254) NOT NULL,
	"status" "notification_status" NOT NULL,
	"message" text NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "repair_alerts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"camp_id" uuid NOT NULL,
	"room_id" uuid,
	"bed_id" uuid,
	"title" varchar(160) NOT NULL,
	"description" text DEFAULT '' NOT NULL,
	"category" "alert_category" DEFAULT 'other' NOT NULL,
	"priority" "alert_priority" DEFAULT 'medium' NOT NULL,
	"status" "alert_status" DEFAULT 'open' NOT NULL,
	"reported_by" varchar(120) NOT NULL,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rooms" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"camp_id" uuid NOT NULL,
	"room_number" varchar(24) NOT NULL,
	"floor" integer DEFAULT 0 NOT NULL,
	"room_type" varchar(48) NOT NULL,
	"max_beds" integer NOT NULL,
	"status" "room_status" DEFAULT 'active' NOT NULL,
	CONSTRAINT "rooms_max_beds_positive" CHECK ("rooms"."max_beds" > 0)
);
--> statement-breakpoint
CREATE TABLE "worker_documents" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"worker_id" uuid NOT NULL,
	"doc_type" "document_type" NOT NULL,
	"file_name" varchar(255) NOT NULL,
	"storage_path" varchar(500) NOT NULL,
	"mime_type" varchar(100) NOT NULL,
	"size_bytes" integer NOT NULL,
	"expires_on" date,
	"uploaded_by" varchar(200),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "worker_stays" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"worker_id" uuid NOT NULL,
	"camp_id" uuid NOT NULL,
	"room_id" uuid,
	"bed_id" uuid,
	"room_number" varchar(24),
	"bed_code" varchar(32),
	"check_in_at" timestamp with time zone NOT NULL,
	"check_out_at" timestamp with time zone,
	"end_reason" "stay_end_reason",
	CONSTRAINT "worker_stays_period_valid" CHECK ("worker_stays"."check_out_at" IS NULL OR "worker_stays"."check_out_at" >= "worker_stays"."check_in_at")
);
--> statement-breakpoint
CREATE TABLE "workers" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_code" varchar(32) NOT NULL,
	"full_name" varchar(160) NOT NULL,
	"phone" varchar(32),
	"department" varchar(80) NOT NULL,
	"role" varchar(80) NOT NULL,
	"current_camp_id" uuid,
	"current_bed_id" uuid,
	"check_in_at" timestamp with time zone,
	"check_out_at" timestamp with time zone,
	"status" "worker_status" DEFAULT 'active' NOT NULL,
	CONSTRAINT "workers_bed_requires_camp" CHECK ("workers"."current_bed_id" IS NULL OR "workers"."current_camp_id" IS NOT NULL)
);
--> statement-breakpoint
ALTER TABLE "app_users" ADD CONSTRAINT "app_users_camp_id_camps_id_fk" FOREIGN KEY ("camp_id") REFERENCES "public"."camps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beds" ADD CONSTRAINT "beds_camp_id_camps_id_fk" FOREIGN KEY ("camp_id") REFERENCES "public"."camps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "beds" ADD CONSTRAINT "beds_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "camp_audit_logs" ADD CONSTRAINT "camp_audit_logs_camp_id_camps_id_fk" FOREIGN KEY ("camp_id") REFERENCES "public"."camps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "camp_audit_logs" ADD CONSTRAINT "camp_audit_logs_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_log" ADD CONSTRAINT "notification_log_alert_id_repair_alerts_id_fk" FOREIGN KEY ("alert_id") REFERENCES "public"."repair_alerts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_alerts" ADD CONSTRAINT "repair_alerts_camp_id_camps_id_fk" FOREIGN KEY ("camp_id") REFERENCES "public"."camps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_alerts" ADD CONSTRAINT "repair_alerts_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "repair_alerts" ADD CONSTRAINT "repair_alerts_bed_id_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."beds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rooms" ADD CONSTRAINT "rooms_camp_id_camps_id_fk" FOREIGN KEY ("camp_id") REFERENCES "public"."camps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_documents" ADD CONSTRAINT "worker_documents_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_stays" ADD CONSTRAINT "worker_stays_worker_id_workers_id_fk" FOREIGN KEY ("worker_id") REFERENCES "public"."workers"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_stays" ADD CONSTRAINT "worker_stays_camp_id_camps_id_fk" FOREIGN KEY ("camp_id") REFERENCES "public"."camps"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_stays" ADD CONSTRAINT "worker_stays_room_id_rooms_id_fk" FOREIGN KEY ("room_id") REFERENCES "public"."rooms"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "worker_stays" ADD CONSTRAINT "worker_stays_bed_id_beds_id_fk" FOREIGN KEY ("bed_id") REFERENCES "public"."beds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workers" ADD CONSTRAINT "workers_current_camp_id_camps_id_fk" FOREIGN KEY ("current_camp_id") REFERENCES "public"."camps"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "workers" ADD CONSTRAINT "workers_current_bed_id_beds_id_fk" FOREIGN KEY ("current_bed_id") REFERENCES "public"."beds"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "app_users_email_unique" ON "app_users" USING btree ("email");--> statement-breakpoint
CREATE UNIQUE INDEX "app_users_auth_user_unique" ON "app_users" USING btree ("auth_user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "beds_camp_bed_code_unique" ON "beds" USING btree ("camp_id","bed_code");--> statement-breakpoint
CREATE INDEX "beds_room_idx" ON "beds" USING btree ("room_id");--> statement-breakpoint
CREATE INDEX "beds_camp_status_idx" ON "beds" USING btree ("camp_id","status");--> statement-breakpoint
CREATE INDEX "camp_audit_logs_camp_created_idx" ON "camp_audit_logs" USING btree ("camp_id","created_at");--> statement-breakpoint
CREATE INDEX "camp_audit_logs_created_idx" ON "camp_audit_logs" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "camp_audit_logs_worker_idx" ON "camp_audit_logs" USING btree ("worker_id");--> statement-breakpoint
CREATE UNIQUE INDEX "camps_code_unique" ON "camps" USING btree ("code");--> statement-breakpoint
CREATE INDEX "camps_status_idx" ON "camps" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "notification_log_dedupe" ON "notification_log" USING btree ("alert_id","kind","channel");--> statement-breakpoint
CREATE INDEX "notification_log_created_idx" ON "notification_log" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "repair_alerts_camp_status_idx" ON "repair_alerts" USING btree ("camp_id","status");--> statement-breakpoint
CREATE INDEX "repair_alerts_priority_idx" ON "repair_alerts" USING btree ("priority");--> statement-breakpoint
CREATE INDEX "repair_alerts_created_at_idx" ON "repair_alerts" USING btree ("created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "rooms_camp_room_number_unique" ON "rooms" USING btree ("camp_id","room_number");--> statement-breakpoint
CREATE INDEX "rooms_camp_idx" ON "rooms" USING btree ("camp_id");--> statement-breakpoint
CREATE INDEX "worker_documents_worker_idx" ON "worker_documents" USING btree ("worker_id");--> statement-breakpoint
CREATE INDEX "worker_documents_expiry_idx" ON "worker_documents" USING btree ("expires_on");--> statement-breakpoint
CREATE INDEX "worker_stays_worker_idx" ON "worker_stays" USING btree ("worker_id","check_in_at");--> statement-breakpoint
CREATE INDEX "worker_stays_camp_period_idx" ON "worker_stays" USING btree ("camp_id","check_in_at","check_out_at");--> statement-breakpoint
CREATE UNIQUE INDEX "worker_stays_one_open_per_worker" ON "worker_stays" USING btree ("worker_id") WHERE "worker_stays"."check_out_at" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "workers_employee_code_unique" ON "workers" USING btree ("employee_code");--> statement-breakpoint
CREATE UNIQUE INDEX "workers_current_bed_unique" ON "workers" USING btree ("current_bed_id");--> statement-breakpoint
CREATE INDEX "workers_current_camp_idx" ON "workers" USING btree ("current_camp_id");--> statement-breakpoint
CREATE INDEX "workers_status_idx" ON "workers" USING btree ("status");