// Mengisi Factory dan master aktivitas. Aman dijalankan berulang.
import { notInArray, sql } from 'drizzle-orm';

import { CHECKLIST_TEMPLATE, FACTORY_NAMES } from './seed/checklist-template.js';
import { connect } from './seed/connect.js';
import { activities, activitySchedules, factories } from './schema/index.js';

const { pool, db } = connect();

try {
  await db.transaction(async (tx) => {
    await tx
      .insert(factories)
      .values(FACTORY_NAMES.map((name) => ({ name })))
      .onConflictDoNothing();

    const scheduleIds: string[] = [];

    for (const block of CHECKLIST_TEMPLATE) {
      for (const [index, activity] of block.activities.entries()) {
        const fields = {
          area: block.area,
          title: activity.title,
          details: activity.details ?? [],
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

    // Jadwal yang tidak lagi ada di template dinonaktifkan, tidak dihapus.
    await tx
      .update(activitySchedules)
      .set({ isActive: false })
      .where(notInArray(activitySchedules.id, scheduleIds));

    console.log(`Seed selesai: ${FACTORY_NAMES.length} factory, ${scheduleIds.length} jadwal.`);
  });
} finally {
  await pool.end();
}
