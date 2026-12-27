ALTER TABLE "activities" ADD COLUMN "checklist_type" varchar(50) DEFAULT 'CUT_TO_BOX' NOT NULL;--> statement-breakpoint
ALTER TABLE "daily_checklists" ADD COLUMN "checklist_type" varchar(50) DEFAULT 'CUT_TO_BOX' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "building" varchar(100) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "area" varchar(100) DEFAULT '' NOT NULL;