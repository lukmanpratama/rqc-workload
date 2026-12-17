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
