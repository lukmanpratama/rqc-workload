export type MdCalibrationResult = 'PASS' | 'FAIL';
export type MdMachineCondition = 'OK' | 'NOT_OK';
export type MdCalibrationSlotStatus = 'NOT_STARTED' | 'IN_PROGRESS' | 'SUBMITTED';

export interface MdMachineDto {
  id: string;
  serialNumber: string;
  qrCode: string;
  typeMesin: string | null;
  areaCalibration: string | null;
  fileCertification: string | null;
  image: string | null;
  barcode: string | null;
  barcodeViewReport: string | null;
  factory: string | null;
  cell: string | null;
  building: string | null;
}

export interface MdCalibrationSlotPhotoDto {
  id: string;
}

export interface MdCalibrationSlotDto {
  id: string;
  number: number;
  startTime: string;
  endTime: string;
  status: MdCalibrationSlotStatus;
  acrylic: MdCalibrationResult | null;
  ferrous: MdCalibrationResult | null;
  ferrousAcrylic: MdCalibrationResult | null;
  nonFerrous: MdCalibrationResult | null;
  conditionalMachine: MdMachineCondition | null;
  remarks: string;
  photos: MdCalibrationSlotPhotoDto[];
}

export interface MdCalibrationSessionDto {
  id: string;
  date: string;
  slots: MdCalibrationSlotDto[];
}

export interface MdMachineLookupDto {
  machine: MdMachineDto;
  session: MdCalibrationSessionDto | null;
}

export interface MdCalibrationMachineDto {
  machine: MdMachineDto;
  session: MdCalibrationSessionDto;
}

export interface MdCalibrationHistoryDto {
  id: string;
  date: string;
  scannedAt: string;
  machine: MdMachineDto;
  session: MdCalibrationSessionDto;
  status: MdCalibrationSlotStatus;
  totalPoints: number;
  completedPoints: number;
  notOkPoints: number;
}

export interface MdCalibrationPointSummaryDto {
  pass: number;
  fail: number;
  filled: number;
}

export interface MdCalibrationAdminSlotDto {
  id: string;
  number: number;
  startTime: string;
  endTime: string;
  status: MdCalibrationSlotStatus;
  acrylic: MdCalibrationResult | null;
  ferrous: MdCalibrationResult | null;
  ferrousAcrylic: MdCalibrationResult | null;
  nonFerrous: MdCalibrationResult | null;
  conditionalMachine: MdMachineCondition | null;
  remarks: string;
  photos: string[];
}

export interface MdCalibrationAdminDto {
  id: string;
  date: string;
  scannedAt: string;
  serialNumber: string;
  qrCode: string;
  typeMesin: string | null;
  areaCalibration: string | null;
  factory: string | null;
  cell: string | null;
  building: string | null;
  rqcNik: string;
  rqcName: string;
  status: MdCalibrationSlotStatus;
  completedSlots: number;
  totalSlots: number;
  summary: {
    acrylic: MdCalibrationPointSummaryDto;
    ferrous: MdCalibrationPointSummaryDto;
    ferrousAcrylic: MdCalibrationPointSummaryDto;
    nonFerrous: MdCalibrationPointSummaryDto;
    conditionalMachine: MdCalibrationPointSummaryDto;
  };
  slots: MdCalibrationAdminSlotDto[];
}

export interface MdCalibrationAdminOptionsDto {
  machines: {
    id: string;
    serialNumber: string;
    typeMesin: string | null;
    factory: string | null;
    cell: string | null;
  }[];
  users: {
    id: string;
    nik: string;
    name: string;
  }[];
}
