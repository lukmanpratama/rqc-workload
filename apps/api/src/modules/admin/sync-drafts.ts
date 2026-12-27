import { sql } from 'drizzle-orm';

import type { Database } from '../../database/database.provider.js';

/**
 * Menyamakan Cell yang belum dikirim (hari ini dan sesudahnya) dengan master Point SOP:
 * point baru ditambahkan, point yang diubah diperbarui, dan point yang dihapus atau
 * dinonaktifkan dibuang bila belum diisi. Cell terkirim dan riwayat tidak disentuh.
 */
export async function syncDraftCells(db: Database, today: string): Promise<void> {
  const drafts = sql`
    SELECT cell.id FROM daily_cell_checks AS cell
    JOIN daily_checklists AS checklist ON checklist.id = cell.daily_checklist_id
    WHERE cell.submitted_at IS NULL AND checklist.checklist_date >= ${today}`;

  await db.transaction(async (tx) => {
    await tx.execute(sql`
      DELETE FROM checklist_items AS item
      USING activity_schedules AS schedule, activities AS activity,
        daily_cell_checks AS cell, daily_checklists AS checklist
      WHERE schedule.id = item.activity_schedule_id
        AND activity.id = schedule.activity_id
        AND cell.id = item.daily_cell_check_id
        AND checklist.id = cell.daily_checklist_id
        AND item.result IS NULL
        AND item.daily_cell_check_id IN (${drafts})
        AND (NOT schedule.is_active OR activity.checklist_type <> checklist.checklist_type)`);

    await tx.execute(sql`
      UPDATE checklist_items AS item SET
        start_time = schedule.start_time, end_time = schedule.end_time, number = schedule.number,
        area = activity.area, process = activity.process, title = activity.title,
        type = CASE WHEN item.result IS NULL THEN activity.type ELSE item.type END
      FROM activity_schedules AS schedule
      JOIN activities AS activity ON activity.id = schedule.activity_id
      WHERE schedule.id = item.activity_schedule_id AND item.daily_cell_check_id IN (${drafts})`);

    await tx.execute(sql`
      INSERT INTO checklist_items (daily_cell_check_id, activity_schedule_id, start_time,
        end_time, number, area, process, title, details, detail_results, type)
      SELECT draft.id, schedule.id, schedule.start_time, schedule.end_time, schedule.number,
        activity.area, activity.process, activity.title, activity.details,
        (SELECT coalesce(jsonb_agg(NULL::text), '[]'::jsonb)
           FROM jsonb_array_elements(activity.details)),
        activity.type
      FROM (${drafts}) AS draft
      JOIN daily_cell_checks AS cell ON cell.id = draft.id
      JOIN daily_checklists AS checklist ON checklist.id = cell.daily_checklist_id
      CROSS JOIN activity_schedules AS schedule
      JOIN activities AS activity ON activity.id = schedule.activity_id
      WHERE schedule.is_active AND activity.checklist_type = checklist.checklist_type
      ON CONFLICT (daily_cell_check_id, activity_schedule_id) DO NOTHING`);
  });
}
