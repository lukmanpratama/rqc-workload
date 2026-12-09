// Seluruh tabel Drizzle diekspor dari sini. Satu-satunya sumber schema.
// Sengaja satu file: drizzle-kit tidak dapat mengikuti import berakhiran .js.
import { ACTIVITY_RESULTS, ACTIVITY_TYPES, CHECKLIST_STATUSES, USER_ROLES } from '@rqc/shared';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  serial,
  text,
  timestamp,
  unique,
  uuid,
  varchar,
} from 'drizzle-orm/pg-core';

export const userRole = pgEnum('user_role', USER_ROLES);
export const activityType = pgEnum('activity_type', ACTIVITY_TYPES);
export const activityResult = pgEnum('activity_result', ACTIVITY_RESULTS);
export const checklistStatus = pgEnum('checklist_status', CHECKLIST_STATUSES);

const id = () => uuid().primaryKey().defaultRandom();
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow();

export const users = pgTable('users', {
  id: id(),
  nik: varchar({ length: 20 }).notNull().unique(),
  name: text().notNull(),
  role: userRole().notNull(),
  passwordHash: text('password_hash').notNull(),
  isActive: boolean('is_active').notNull().default(true),
  createdAt: createdAt(),
});

export const sessions = pgTable(
  'sessions',
  {
    // HMAC dari token cookie, bukan token aslinya.
    id: varchar({ length: 64 }).primaryKey(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('sessions_expires_at_idx').on(table.expiresAt)],
);

/** Master PO dari file import. Satu PO bisa memiliki beberapa Article. */
export const poMasters = pgTable(
  'po_masters',
  {
    id: serial().primaryKey(),
    poNumber: varchar('po_number', { length: 30 }).notNull(),
    article: varchar({ length: 30 }).notNull(),
    model: varchar({ length: 100 }).notNull(),
    destination: varchar({ length: 100 }).notNull(),
    // Format file sumber, contoh F2 dan F2-14.
    factoryCode: varchar('factory_code', { length: 10 }).notNull().default(''),
    cellCode: varchar('cell_code', { length: 20 }).notNull().default(''),
  },
  (table) => [
    unique('po_masters_po_article_uq').on(table.poNumber, table.article),
    index('po_masters_cell_code_idx').on(table.cellCode),
  ],
);

export const defectMasters = pgTable(
  'defect_masters',
  {
    id: serial().primaryKey(),
    area: varchar({ length: 50 }).notNull(),
    name: varchar({ length: 100 }).notNull(),
    description: text().notNull().default(''),
  },
  (table) => [unique('defect_masters_area_name_uq').on(table.area, table.name)],
);

export const factories = pgTable('factories', {
  id: serial().primaryKey(),
  name: varchar({ length: 50 }).notNull().unique(),
});

export const cells = pgTable(
  'cells',
  {
    id: id(),
    factoryId: integer('factory_id')
      .notNull()
      .references(() => factories.id),
    number: integer().notNull(),
  },
  (table) => [unique('cells_factory_number_uq').on(table.factoryId, table.number)],
);

export const activities = pgTable('activities', {
  id: id(),
  code: varchar({ length: 50 }).notNull().unique(),
  area: varchar({ length: 100 }).notNull(),
  // Kelompok point di dalam area, dipakai dashboard (Area, Proses, Point SOP).
  process: varchar({ length: 100 }).notNull().default(''),
  title: text().notNull(),
  details: jsonb().$type<string[]>().notNull().default([]),
  type: activityType().notNull(),
});

export const activitySchedules = pgTable(
  'activity_schedules',
  {
    id: id(),
    activityId: uuid('activity_id')
      .notNull()
      .references(() => activities.id),
    startTime: varchar('start_time', { length: 5 }).notNull(),
    endTime: varchar('end_time', { length: 5 }).notNull(),
    number: integer().notNull(),
    isActive: boolean('is_active').notNull().default(true),
  },
  (table) => [unique('activity_schedules_activity_start_uq').on(table.activityId, table.startTime)],
);

export const dailyChecklists = pgTable(
  'daily_checklists',
  {
    id: id(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id),
    checklistDate: date('checklist_date', { mode: 'string' }).notNull(),
    status: checklistStatus().notNull().default('DRAFT'),
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [unique('daily_checklists_user_date_uq').on(table.userId, table.checklistDate)],
);

export const dailyCellChecks = pgTable(
  'daily_cell_checks',
  {
    id: id(),
    dailyChecklistId: uuid('daily_checklist_id')
      .notNull()
      .references(() => dailyChecklists.id, { onDelete: 'cascade' }),
    cellId: uuid('cell_id')
      .notNull()
      .references(() => cells.id),
    poNumber: varchar('po_number', { length: 100 }).notNull().default(''),
    article: varchar({ length: 100 }).notNull().default(''),
    model: varchar({ length: 100 }).notNull().default(''),
    destination: varchar({ length: 100 }).notNull().default(''),
    // Diisi saat Cell dikirim; setelahnya Cell tidak dapat diubah.
    submittedAt: timestamp('submitted_at', { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [unique('daily_cell_checks_checklist_cell_uq').on(table.dailyChecklistId, table.cellId)],
);

export const checklistItems = pgTable(
  'checklist_items',
  {
    id: id(),
    dailyCellCheckId: uuid('daily_cell_check_id')
      .notNull()
      .references(() => dailyCellChecks.id, { onDelete: 'cascade' }),
    activityScheduleId: uuid('activity_schedule_id')
      .notNull()
      .references(() => activitySchedules.id),
    // Salinan master saat checklist dibuat, agar riwayat tidak berubah.
    startTime: varchar('start_time', { length: 5 }).notNull(),
    endTime: varchar('end_time', { length: 5 }).notNull(),
    number: integer().notNull(),
    area: varchar({ length: 100 }).notNull(),
    process: varchar({ length: 100 }).notNull().default(''),
    title: text().notNull(),
    details: jsonb().$type<string[]>().notNull().default([]),
    type: activityType().notNull(),
    // Hasil per sub-point (urutan sama dengan details). result dihitung dari sini bila ada.
    detailResults: jsonb('detail_results')
      .$type<((typeof ACTIVITY_RESULTS)[number] | null)[]>()
      .notNull()
      .default([]),
    result: activityResult(),
    remarks: text().notNull().default(''),
  },
  (table) => [
    unique('checklist_items_cell_schedule_uq').on(table.dailyCellCheckId, table.activityScheduleId),
  ],
);

export const validationFindings = pgTable(
  'validation_findings',
  {
    id: id(),
    checklistItemId: uuid('checklist_item_id')
      .notNull()
      .references(() => checklistItems.id, { onDelete: 'cascade' }),
    defectName: varchar('defect_name', { length: 100 }).notNull().default(''),
    qty: integer(),
    description: text().notNull().default(''),
    createdAt: createdAt(),
  },
  (table) => [index('validation_findings_item_idx').on(table.checklistItemId)],
);

export const defectPhotos = pgTable(
  'defect_photos',
  {
    id: id(),
    validationFindingId: uuid('validation_finding_id')
      .notNull()
      .references(() => validationFindings.id, { onDelete: 'cascade' }),
    storageKey: varchar('storage_key', { length: 200 }).notNull().unique(),
    mimeType: varchar('mime_type', { length: 50 }).notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    createdAt: createdAt(),
  },
  (table) => [index('defect_photos_finding_idx').on(table.validationFindingId)],
);
