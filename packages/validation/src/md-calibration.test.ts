import { describe, expect, it } from 'vitest';

import {
  mdCalibrationAdminCreateSchema,
  mdCalibrationAdminQuerySchema,
  mdCalibrationAdminUpdateSchema,
  mdCalibrationSlotDraftSchema,
  mdMachineSchema,
} from './md-calibration.js';

describe('MD machine schema', () => {
  it('requires a serial number and defaults an empty QR code for generated machine labels', () => {
    expect(mdMachineSchema.parse({ serialNumber: ' SN-001 ' })).toEqual({
      serialNumber: 'SN-001',
      qrCode: '',
      typeMesin: '',
      areaCalibration: '',
      fileCertification: '',
      factory: '',
      cell: '',
      building: '',
    });
    expect(mdMachineSchema.safeParse({ serialNumber: ' ' }).success).toBe(false);
  });
});

describe('MD calibration admin query schema', () => {
  it('accepts a date range and status and rejects reversed ranges', () => {
    expect(
      mdCalibrationAdminQuerySchema.parse({
        from: '2026-12-01',
        to: '2026-12-17',
        status: 'SUBMITTED',
      }).status,
    ).toBe('SUBMITTED');
    expect(
      mdCalibrationAdminQuerySchema.safeParse({
        from: '2026-12-17',
        to: '2026-12-01',
      }).success,
    ).toBe(false);
  });
});

describe('MD calibration draft & CRUD schemas', () => {
  it('accepts partial draft updates and rejects empty payloads', () => {
    expect(mdCalibrationSlotDraftSchema.parse({ acrylic: 'PASS' })).toEqual({
      acrylic: 'PASS',
    });
    expect(mdCalibrationSlotDraftSchema.safeParse({}).success).toBe(false);
  });

  it('requires all 5 points and remarks for NOT OK when status is SUBMITTED', () => {
    const valid = {
      machineId: '11111111-1111-4111-8111-111111111111',
      userId: '22222222-2222-4222-8222-222222222222',
      date: '2026-12-17',
      slotNumber: 1,
      status: 'SUBMITTED',
      acrylic: 'PASS',
      ferrous: 'PASS',
      ferrousAcrylic: 'PASS',
      nonFerrous: 'PASS',
      conditionalMachine: 'OK',
      remarks: '',
    };
    expect(mdCalibrationAdminCreateSchema.safeParse(valid).success).toBe(true);
    expect(
      mdCalibrationAdminCreateSchema.safeParse({
        ...valid,
        conditionalMachine: 'NOT_OK',
        remarks: ' ',
      }).success,
    ).toBe(false);
    expect(
      mdCalibrationAdminUpdateSchema.safeParse({
        status: 'SUBMITTED',
        acrylic: null,
        ferrous: 'PASS',
        ferrousAcrylic: 'PASS',
        nonFerrous: 'PASS',
        conditionalMachine: 'OK',
        remarks: '',
      }).success,
    ).toBe(false);
  });
});
