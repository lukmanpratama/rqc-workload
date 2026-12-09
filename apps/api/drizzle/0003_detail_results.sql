ALTER TABLE "checklist_items" ADD COLUMN "detail_results" jsonb DEFAULT '[]'::jsonb NOT NULL;--> statement-breakpoint
-- Point lama dengan sub-point: setiap sub-point memakai hasil point (atau kosong).
UPDATE "checklist_items"
SET "detail_results" = to_jsonb(array_fill("result"::text, ARRAY[jsonb_array_length("details")]))
WHERE jsonb_array_length("details") > 0;