ALTER TABLE "activities" ADD COLUMN "process" varchar(100) DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "checklist_items" ADD COLUMN "process" varchar(100) DEFAULT '' NOT NULL;