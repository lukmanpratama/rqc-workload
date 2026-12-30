// Mengisi Factory dan master aktivitas. Aman dijalankan berulang.
import { and, eq, inArray, notInArray, notLike, sql } from 'drizzle-orm';

import {
  CHECKLIST_TEMPLATE,
  FACTORY_NAMES,
  HOTPRESS_CHECKLIST_TEMPLATE,
  INHOUSE_HF_WELDING_CHECKLIST_TEMPLATE,
  INHOUSE_NOSEW_CHECKLIST_TEMPLATE,
  INHOUSE_PRINTING_CHECKLIST_TEMPLATE,
  LEGACY_PROCESS_BY_CODE,
  ROLLING_COMPOUND_CHECKLIST_TEMPLATE,
  STOCKFIT_CHECKLIST_TEMPLATE,
} from './seed/checklist-template.js';
import { connect } from './seed/connect.js';
import { activities, activitySchedules, checklistItems, factories } from './schema/index.js';

const { pool, db } = connect();
const ALL_TEMPLATES = [
  ...CHECKLIST_TEMPLATE,
  ...HOTPRESS_CHECKLIST_TEMPLATE,
  ...STOCKFIT_CHECKLIST_TEMPLATE,
  ...ROLLING_COMPOUND_CHECKLIST_TEMPLATE,
  ...INHOUSE_NOSEW_CHECKLIST_TEMPLATE,
  ...INHOUSE_PRINTING_CHECKLIST_TEMPLATE,
  ...INHOUSE_HF_WELDING_CHECKLIST_TEMPLATE,
];

try {
  await db.transaction(async (tx) => {
    await tx
      .insert(factories)
      .values(FACTORY_NAMES.map((name) => ({ name })))
      .onConflictDoNothing();

    const scheduleIds: string[] = [];

    for (const block of ALL_TEMPLATES) {
      for (const [index, activity] of block.activities.entries()) {
        const fields = {
          checklistType: block.checklistType ?? 'CUT_TO_BOX',
          area: block.area,
          title: activity.title,
          process: activity.process,
          details: [],
          type: activity.type,
        };
        const [saved] = await tx
          .insert(activities)
          .values({ code: activity.code, ...fields })
          .onConflictDoUpdate({ target: activities.code, set: fields })
          .returning({ id: activities.id });

        const [schedule] = await tx
          .insert(activitySchedules)
          .values({
            activityId: saved!.id,
            startTime: block.startTime,
            endTime: block.endTime,
            number: index + 1,
          })
          .onConflictDoUpdate({
            target: [activitySchedules.activityId, activitySchedules.startTime],
            set: { endTime: block.endTime, number: index + 1, isActive: sql`true` },
          })
          .returning({ id: activitySchedules.id });

        scheduleIds.push(schedule!.id);
      }
    }

    for (const [code, process] of Object.entries(LEGACY_PROCESS_BY_CODE)) {
      await tx
        .update(activities)
        .set({ process })
        .where(and(eq(activities.code, code), eq(activities.process, '')));
    }

    // Item lama yang dibuat sebelum kolom Proses ada ikut diisi dari master.
    await tx.execute(sql`
      UPDATE ${checklistItems} AS item SET process = activity.process
      FROM ${activitySchedules} AS schedule
      JOIN ${activities} AS activity ON activity.id = schedule.activity_id
      WHERE item.activity_schedule_id = schedule.id AND item.process = '' AND activity.process <> ''
    `);

    // Jadwal yang tidak lagi ada di template dinonaktifkan, tidak dihapus.
    // Point tambahan Admin (kode ADM-) bukan bagian template dan dibiarkan.
    const templateOnly = tx
      .select({ id: activities.id })
      .from(activities)
      .where(notLike(activities.code, 'ADM-%'));
    await tx
      .update(activitySchedules)
      .set({ isActive: false })
      .where(
        and(
          notInArray(activitySchedules.id, scheduleIds),
          inArray(activitySchedules.activityId, templateOnly),
        ),
      );

    console.log(`Seed selesai: ${FACTORY_NAMES.length} factory, ${scheduleIds.length} jadwal.`);
  });
} finally {
  await pool.end();
}
