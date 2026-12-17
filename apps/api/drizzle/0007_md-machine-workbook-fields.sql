ALTER TABLE "md_machines" ALTER COLUMN "type_mesin" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "md_machines" ALTER COLUMN "building_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "md_machines" ALTER COLUMN "cell_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "md_machines" ALTER COLUMN "area_id" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "md_machines" ADD COLUMN "area_calibration" varchar(100);--> statement-breakpoint
ALTER TABLE "md_machines" ADD COLUMN "file_certification" text;--> statement-breakpoint
ALTER TABLE "md_machines" ADD COLUMN "image" text;--> statement-breakpoint
ALTER TABLE "md_machines" ADD COLUMN "barcode" varchar(255);--> statement-breakpoint
ALTER TABLE "md_machines" ADD COLUMN "barcode_view_report" text;--> statement-breakpoint
ALTER TABLE "md_machines" ADD COLUMN "building" varchar(100);