// Disalin dari "RQC WORKLOAD CHECKLIST (FINAL).xlsx". Ubah di sini lalu jalankan
// `pnpm db:seed`. Checklist yang sudah dibuat tidak ikut berubah.
//
// Morning Briefing (07.00-08.00) di Excel tidak punya kolom Follow SOP, jadi bukan point
// dan tidak ada di sini; teksnya (MORNING_BRIEFING di @rqc/shared) hanya ditampilkan
// sebagai catatan di web.
import type { ActivityType, ChecklistType } from '@rqc/shared';

export interface TemplateActivity {
  code: string;
  title: string;
  type: ActivityType;
  /** Kelompok point di dalam area; dipakai dashboard. */
  process: string;
}

export interface TemplateBlock {
  checklistType?: ChecklistType;
  startTime: string;
  endTime: string;
  area: string;
  activities: TemplateActivity[];
}

// Kelompok point (level "Proses" di dashboard). Dapat diubah admin di Master Point SOP.
const PROCESS_BY_CODE: Record<string, string> = {
  'ASM-MOLD-BPM-HOT-CODE': 'Mold BPM Panas',
  'ASM-MOLD-BPM-HOT-TEMP': 'Mold BPM Panas',
  'ASM-MOLD-BPM-COLD-CODE': 'Mold BPM Dingin',
  'ASM-MOLD-BPM-COLD-TEMP': 'Mold BPM Dingin',
  'ASM-MOLD-VAMP-HOT-CODE': 'Mold Vamp Press',
  'ASM-MOLD-VAMP-HOT-TEMP': 'Mold Vamp Press',
  'CUT-MATERIAL': 'Persiapan Material & Meja',
  'CUT-BOARD-ROTATE': 'Persiapan Material & Meja',
  'CUT-BOARD-FLAT': 'Persiapan Material & Meja',
  'CUT-TABLE-LEVEL': 'Persiapan Material & Meja',
  'CUT-DIES': 'Cutting Dies',
  'CUT-SKIVING': 'Skiving & Buffing',
  'CUT-RESULT': 'Hasil Cutting',
  'CUT-VALIDATION': 'Validasi Cutting',
  'SEW-NEEDLE': 'Jarum & Benang',
  'SEW-THREAD': 'Jarum & Benang',
  'SEW-NEEDLE-GUARD': 'Jarum & Benang',
  'SEW-SPI': 'Jahitan',
  'SEW-LOCK-STITCH': 'Jahitan',
  'SEW-OPEN-SEAM': 'Jahitan',
  'SEW-LONG-THREAD': 'Jahitan',
  'SEW-VALIDATION': 'Validasi Sewing',
  'ASM-STROBEL': 'Jahit Strobel',
  'ASM-INSERT-LAST': 'Lasting',
  'ASM-LAST-CODE': 'Lasting',
  'ASM-GAUGE': 'Lasting',
  'ASM-ATTACHING': 'Attaching & Press',
  'ASM-UNIVERSAL-PRESS': 'Attaching & Press',
  'ASM-CHILLER': 'Chiller & Sockliner',
  'ASM-SOCKLINER': 'Chiller & Sockliner',
  'ASM-BPFC': 'Chemical & Temperatur',
  'FIN-VALIDATION': 'Validasi Finishing',
};

const standard = (code: string, title: string): TemplateActivity => ({
  code,
  title,
  type: 'STANDARD',
  process: PROCESS_BY_CODE[code] ?? '',
});

const validation = (code: string, title: string): TemplateActivity => ({
  code,
  title,
  type: 'VALIDATION',
  process: PROCESS_BY_CODE[code] ?? '',
});

const MOLD_CHECKS = [
  standard('ASM-MOLD-BPM-HOT-CODE', 'Cek Kode Mold BPM (Back Part Molding) - Panas sesuai SOP'),
  standard(
    'ASM-MOLD-BPM-HOT-TEMP',
    'Cek Temperatur Mold BPM (Back Part Molding) - Panas sesuai SOP',
  ),
  standard('ASM-MOLD-BPM-COLD-CODE', 'Cek Kode Mold BPM (Back Part Molding) - Dingin sesuai SOP'),
  standard(
    'ASM-MOLD-BPM-COLD-TEMP',
    'Cek Temperatur Mold BPM (Back Part Molding) - Dingin sesuai SOP',
  ),
  standard('ASM-MOLD-VAMP-HOT-CODE', 'Cek Kode Mold Vamp Press - Panas sesuai SOP'),
  standard('ASM-MOLD-VAMP-HOT-TEMP', 'Cek Temperatur Mold Vamp Press - Panas sesuai SOP'),
];

export const CHECKLIST_TEMPLATE: TemplateBlock[] = [
  { startTime: '08:00', endTime: '09:00', area: 'Area Assembling', activities: MOLD_CHECKS },
  {
    startTime: '09:00',
    endTime: '10:00',
    area: 'Proses Cutting',
    activities: [
      standard(
        'CUT-MATERIAL',
        'Roving QC mengecek Main material yang akan dipotong sudah OK checking dan sudah ditempel sticker',
      ),
      standard(
        'CUT-BOARD-ROTATE',
        'Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (merah, biru, kuning & hijau)',
      ),
      standard(
        'CUT-BOARD-FLAT',
        'Permukaan cutting board harus rata dengan ketebalan minimal 2 cm',
      ),
      standard(
        'CUT-TABLE-LEVEL',
        'Meja kerataan sebelum digunakan dicek terlebih dahulu menggunakan waterpass untuk memastikan meja tidak miring',
      ),
      standard(
        'CUT-DIES',
        'Roving QC melakukan pengecekan cutting dies yang akan digunakan min. 1 kali dalam satu hari atau saat pergantian model, Cutting dies harus sesuai dengan pola/pattern, tidak berkarat. Mengacu kepada WI Roving Cutting Dies (PWI/QIP/P-02/IK-01)',
      ),
      standard('CUT-SKIVING', 'Skiving & Buffing harus sesuai dengan BSOM'),
      standard('CUT-RESULT', 'Hasil cutting tidak boleh berbulu (hairy), kotor, damage'),
      validation('CUT-VALIDATION', 'Validasi hasil cutting 10 pcs'),
    ],
  },
  {
    startTime: '10:00',
    endTime: '11:00',
    area: 'Proses Sewing',
    activities: [
      standard(
        'SEW-NEEDLE',
        'Roving QC mengecek jarum yang digunakan (Groz Beckert) sesuai SOP. Jenis jarum untuk Leather: Cutting Point dan jenis jarum untuk Synthetic: Round Point',
      ),
      standard('SEW-THREAD', 'Roving QC mengecek jenis benang yang digunakan sesuai SOP'),
      standard('SEW-NEEDLE-GUARD', 'Setiap mesin stitching harus dilengkapi dengan needle guard'),
      standard(
        'SEW-SPI',
        'Jarak jahit (SPI) menyesuaikan dengan standar spesifikasi proses dan model',
      ),
      standard('SEW-LOCK-STITCH', 'Kunci jahitan 3 langkah'),
      standard('SEW-OPEN-SEAM', 'Tidak boleh ada jahit sambungan di area yang terbuka'),
      standard('SEW-LONG-THREAD', 'Tidak boleh ada benang panjang dan jahitan kendor'),
    ],
  },
  {
    startTime: '11:00',
    endTime: '12:00',
    area: 'Proses Sewing',
    activities: [validation('SEW-VALIDATION', 'Validasi Upper 10 pcs')],
  },
  { startTime: '13:00', endTime: '14:00', area: 'Area Assembling', activities: MOLD_CHECKS },
  {
    startTime: '15:00',
    endTime: '16:00',
    area: 'Area Assembling',
    activities: [
      standard('ASM-STROBEL', 'Cek Jahit Strobel'),
      standard('ASM-INSERT-LAST', 'Cek Insert Laste dan Heel Lasting'),
      standard('ASM-LAST-CODE', 'Cek Kode Laste'),
      standard('ASM-GAUGE', 'Cek Gauge Marking'),
      standard('ASM-ATTACHING', 'Cek Attaching'),
      standard('ASM-UNIVERSAL-PRESS', 'Cek Universal Press'),
      standard('ASM-CHILLER', 'Cek suhu Chiller'),
      standard('ASM-SOCKLINER', 'Cek Sockliner'),
      standard('ASM-BPFC', 'Chemical & temperatur mengikuti standard BPFC model yang sedang jalan'),
      validation('FIN-VALIDATION', 'Validasi di area Finishing 10 pasang sepatu'),
    ],
  },
];

/** Point dari template lama (sudah tidak aktif) tetap dikelompokkan agar riwayatnya terbaca. */
export const LEGACY_PROCESS_BY_CODE: Record<string, string> = {
  BRIEFING: 'Morning Briefing',
  'ASM-MOLD-BPM-HOT': 'Mold BPM Panas',
  'ASM-MOLD-BPM-COLD': 'Mold BPM Dingin',
  'ASM-MOLD-VAMP-HOT': 'Mold Vamp Press',
  'CUT-PROCESS': 'Persiapan Material & Meja',
  'SEW-INSPECTION': 'Inspeksi Sewing',
  'SEW-NEEDLE-TYPE': 'Jarum & Benang',
  'SEW-UPPER': 'Jahitan',
};

const hpStandard = (code: string, title: string, process = 'Hot Press'): TemplateActivity => ({
  code,
  title,
  type: 'STANDARD',
  process,
});

const hpValidation = (code: string, title: string, process = 'Hot Press'): TemplateActivity => ({
  code,
  title,
  type: 'VALIDATION',
  process,
});

/** Template dari "RQC BOTTOM - Hotpress Checklist.xlsx" (sheet BOTTOM_HOTPRESS). */
export const HOTPRESS_CHECKLIST_TEMPLATE: TemplateBlock[] = [
  {
    checklistType: 'BOTTOM_HOTPRESS',
    startTime: '07:00',
    endTime: '08:00',
    area: 'Hot Press',
    activities: [
      hpStandard(
        'HP-07-CONFORM',
        'RQC menyiapkan Conform outsole yang sudah sign QIP & prod dan masih berlaku',
      ),
      hpStandard('HP-07-MD', 'RQC melakukan kalibrasi MD'),
    ],
  },
  {
    checklistType: 'BOTTOM_HOTPRESS',
    startTime: '08:00',
    endTime: '10:00',
    area: 'Hot Press',
    activities: [
      hpStandard('HP-08-MD', 'RQC melakukan kalibrasi MD'),
      hpStandard(
        'HP-08-MOLD',
        'RQC mengecek kondisi mold, kode mold & size yang jalan sesuai dengan SOP',
      ),
      hpStandard(
        'HP-08-CURING',
        'RQC mengecek curing( tingkat kematangan outsole ) : temperature, time, pressure sesuai dengan SOP',
      ),
      hpStandard('HP-08-GRANULE', 'RQC melakukan random check penimbangan granule ( 5 cup )'),
      hpStandard(
        'HP-08-INSPECT',
        'RQC melakukan inspeksi hasil mold sebanyak 1 pasang di semua mesin, per kode mold, per size, dan tanggal produksi pada outsole harus jelas',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_HOTPRESS',
    startTime: '10:00',
    endTime: '11:00',
    area: 'Hot Press',
    activities: [
      hpStandard('HP-10-MD', 'RQC melakukan kalibrasi MD'),
      hpStandard(
        'HP-10-PRESS',
        'RQC check random hasil press ( tingkat kematangan outsole ) 5 prs',
      ),
      hpValidation(
        'HP-10-PQR',
        'RQC melakukan validasi secara random setelah pass TQC bersama tim Produksi ( PQR )',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_HOTPRESS',
    startTime: '11:00',
    endTime: '12:00',
    area: 'Hot Press',
    activities: [
      hpStandard('HP-11-MD', 'RQC melakukan kalibrasi MD'),
      hpStandard('HP-11-TRIMING', 'Roving QC melakukan pengecekan triming sesuai SOP', 'Triming'),
      hpValidation('HP-11-TRIMING-VAL', 'RQC Validasi hasil triming secara random 5 Prs', 'Triming'),
      hpStandard('HP-11-SOLDER', 'Roving QC melakukan pengecekan solder sesuai SOP', 'Solder'),
      hpValidation('HP-11-SOLDER-VAL', 'RQC Validasi hasil solder secara random 5 Prs', 'Solder'),
      hpStandard('HP-11-BUFFING', 'RQC melakukan pengecekan proses buffing', 'Buffing'),
      hpValidation('HP-11-BUFFING-VAL', 'RQC Validasi hasil proses buffing secara random 5 Prs', 'Buffing'),
    ],
  },
  {
    checklistType: 'BOTTOM_HOTPRESS',
    startTime: '13:00',
    endTime: '15:00',
    area: 'Hot Press',
    activities: [
      hpStandard(
        'HP-13-CONFORM',
        'RQC menyiapkan Conform outsole yang sudah sign QIP & prod dan masih berlaku',
      ),
      hpStandard('HP-13-MD', 'RQC melakukan kalibrasi MD'),
      hpStandard(
        'HP-13-MOLD',
        'RQC mengecek kondisi mold, kode mold & size yang jalan sesuai dengan SOP',
      ),
      hpStandard(
        'HP-13-CURING',
        'RQC mengecek curing( tingkat kematangan outsole ) : temperature, time, pressure sesuai dengan SOP',
      ),
      hpStandard('HP-13-GRANULE', 'RQC melakukan random check penimbangan granule ( 5 cup )'),
      hpStandard(
        'HP-13-INSPECT',
        'RQC melakukan inspeksi hasil mold sebanyak 1 pasang di semua mesin, per kode mold, per size, dan tanggal produksi pada outsole harus jelas',
      ),
      hpValidation(
        'HP-13-PQR',
        'RQC melakukan validasi secara random setelah pass TQC bersama tim Produksi ( PQR )',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_HOTPRESS',
    startTime: '15:00',
    endTime: '16:00',
    area: 'Hot Press',
    activities: [
      hpStandard('HP-15-MD', 'RQC melakukan kalibrasi MD'),
      hpStandard('HP-15-TRIMING', 'Roving QC melakukan pengecekan triming sesuai SOP', 'Triming'),
      hpValidation('HP-15-TRIMING-VAL', 'RQC Validasi hasil triming secara random 5 Prs', 'Triming'),
      hpStandard('HP-15-SOLDER', 'Roving QC melakukan pengecekan solder sesuai SOP', 'Solder'),
      hpValidation('HP-15-SOLDER-VAL', 'RQC Validasi hasil solder secara random 5 Prs', 'Solder'),
      hpStandard('HP-15-BUFFING', 'RQC melakukan pengecekan proses buffing', 'Buffing'),
      hpValidation('HP-15-BUFFING-VAL', 'RQC Validasi hasil proses buffing secara random 5 Prs', 'Buffing'),
    ],
  },
];

const sfStandard = (code: string, title: string, process = 'Stockfit'): TemplateActivity => ({
  code,
  title,
  type: 'STANDARD',
  process,
});

const sfValidation = (code: string, title: string, process = 'Stockfit'): TemplateActivity => ({
  code,
  title,
  type: 'VALIDATION',
  process,
});

/** Template dari "RQC Stockfitting.xlsx" (sheet Stockfitting; Degreaser & UV Process masuk area Stockfit). */
export const STOCKFIT_CHECKLIST_TEMPLATE: TemplateBlock[] = [
  {
    checklistType: 'BOTTOM_STOCKFIT',
    startTime: '07:00',
    endTime: '08:00',
    area: 'Stockfit',
    activities: [
      sfStandard(
        'SF-07-CONFORM',
        'RQC menyiapkan Conform outsole yang sudah sign QIP & prod dan masih berlaku',
      ),
      sfStandard('SF-07-MD', 'RQC melakukan kalibrasi MD'),
    ],
  },
  {
    checklistType: 'BOTTOM_STOCKFIT',
    startTime: '09:00',
    endTime: '10:00',
    area: 'Stockfit',
    activities: [
      sfStandard(
        'SF-09-DEGREASER-TEMP',
        'RQC & LAB mengecheck Prosess Degreaser temperature & Ph (Alkali, Acid & Water) sesuai dengan SOP',
        'Degreaser',
      ),
      sfStandard(
        'SF-09-DEGREASER-DRY',
        'RQC & LAB mengecheck Prosess Preheating/ Drying (Temperature & Timer) sesuai dengan SOP',
        'Degreaser',
      ),
      sfStandard(
        'SF-09-UV-TEMP',
        'RQC & LAB mengecheck Prosess UV (Temperature & Timer) sesuai dengan SOP',
        'UV Process',
      ),
      sfValidation(
        'SF-09-UV-VAL',
        'RQC melakukan validasi secara random hasil UV 5 Prs',
        'UV Process',
      ),
      sfValidation(
        'SF-09-UV-STAMP-VAL',
        'RQC melakukan validasi secara random hasil stamp UV random 5 Prs',
        'UV Process',
      ),
      sfStandard(
        'SF-09-UV-3D',
        'RQC & LAB Mengecheck Prosess UV 3D (Temperature & Joule) mengikuti SOP',
        'UV Process',
      ),
      sfValidation(
        'SF-09-UV-PQR',
        'RQC melakukan validasi secara random setelah pass TQC bersama tim Produksi ( PQR )',
        'UV Process',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_STOCKFIT',
    startTime: '10:00',
    endTime: '11:00',
    area: 'Stockfit',
    activities: [
      sfStandard(
        'SF-10-PRIMER-TEMP',
        'RQC & LAB mengecheck proses primer (Rubber/ IP/Phylon/ TPU)/ cleaner (Rubber/ TPU): Temperature & Timer mengikuti standard BPFC',
      ),
      sfStandard(
        'SF-10-PRIMER-POTLIFE',
        'RQC mengecheck pergantian sikat dan potlife mengikuti standard BPFC',
      ),
      sfValidation(
        'SF-10-PRIMER-VAL',
        'RQC melakukan validasi secara random hasil primer (Rubber/ IP/Phylon/ TPU)/ cleaner (Rubber/ TPU) 10 Prs',
      ),
      sfStandard(
        'SF-10-CEMENT-TEMP',
        'RQC & LAB mengecheck proses cementing (Rubber/IP/Phylon/ TPU) : Temperature & Timer mengikuti standard BPFC',
      ),
      sfStandard(
        'SF-10-CEMENT-POTLIFE',
        'RQC mengecheck pergantian sikat dan potlife mengikuti standard BPFC',
      ),
      sfValidation(
        'SF-10-CEMENT-VAL',
        'RQC melakukan validasi secara random hasil cementing 5 Prs',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_STOCKFIT',
    startTime: '11:00',
    endTime: '12:00',
    area: 'Stockfit',
    activities: [
      sfStandard('SF-11-TEMPEL-1', 'RQC mengechek urutan proses tempel mengikuti SOP'),
      sfValidation('SF-11-TEMPEL-VAL-1', 'RQC melakukan validasi secara random hasil tempel 5 Prs'),
      sfStandard('SF-11-TEMPEL-2', 'RQC mengechek urutan proses tempel mengikuti SOP'),
      sfStandard(
        'SF-11-PRESS',
        'RQC mengecheck tekanan & timer Universal Press & Press pad sesuai dengan model yang jalan',
      ),
      sfStandard('SF-11-CARBON', 'RQC mengecheck Report Carbon Press'),
      sfStandard('SF-11-CHILLER', 'RQC & LAB mengecheck Chiller : Temperature & Timer'),
      sfValidation('SF-11-TEMPEL-VAL-2', 'RQC melakukan validasi secara random hasil tempel 5 Prs'),
      sfValidation(
        'SF-11-PQR',
        'RQC melakukan validasi secara random setelah pass TQC bersama tim Produksi ( PQR )',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_STOCKFIT',
    startTime: '13:00',
    endTime: '15:00',
    area: 'Stockfit',
    activities: [
      sfStandard(
        'SF-13-CONFORM',
        'RQC menyiapkan Conform outsole yang sudah sign QIP & prod dan masih berlaku',
      ),
      sfStandard('SF-13-MD', 'RQC melakukan kalibrasi MD'),
      sfStandard(
        'SF-13-PRIMER-TEMP-1',
        'RQC & LAB mengecheck proses primer (Rubber/ IP/Phylon/ TPU)/ cleaner (Rubbe/ TPU): Temperature & Timer mengikuti standard BPFC',
      ),
      sfStandard(
        'SF-13-PRIMER-POTLIFE',
        'RQC mengecheck pergantian sikat dan potlife mengikuti standard BPFC',
      ),
      sfValidation(
        'SF-13-PRIMER-VAL',
        'RQC melakukan validasi secara random hasil primer/ cleaner (Rubber/Eva Phylon/ TPU) 10 Prs',
      ),
      sfStandard(
        'SF-13-PRIMER-TEMP-2',
        'RQC & LAB mengecheck proses primer (Rubber/ IP/Phylon/ TPU)/ cleaner (Rubbe/ TPU): Temperature & Timer mengikuti standard BPFC',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_STOCKFIT',
    startTime: '15:00',
    endTime: '16:00',
    area: 'Stockfit',
    activities: [
      sfStandard(
        'SF-15-CEMENT-POTLIFE',
        'RQC mengecheck pergantian sikat dan potlife mengikuti standard BPFC',
      ),
      sfValidation(
        'SF-15-CEMENT-VAL',
        'RQC melakukan validasi secara random hasil cementing 5 Prs',
      ),
      sfStandard('SF-15-TEMPEL-1', 'RQC mengechek urutan proses tempel mengikuti SOP'),
      sfValidation('SF-15-TEMPEL-VAL-1', 'RQC melakukan validasi secara random hasil tempel 5 Prs'),
      sfStandard('SF-15-TEMPEL-2', 'RQC mengechek urutan proses tempel mengikuti SOP'),
      sfStandard(
        'SF-15-PRESS',
        'RQC mengecheck tekanan & timer Universal Press & Press pad sesuai dengan model yang jalan',
      ),
      sfStandard('SF-15-CARBON', 'RQC mengecheck Report Carbon Press'),
      sfStandard('SF-15-CHILLER', 'RQC & LAB mengecheck Chiller : Temperature & Timer'),
      sfValidation('SF-15-TEMPEL-VAL-2', 'RQC melakukan validasi secara random hasil tempel 5 Prs'),
      sfValidation(
        'SF-15-PQR',
        'RQC melakukan validasi secara random setelah pass TQC bersama tim Produksi ( PQR )',
      ),
    ],
  },
];

export const FACTORY_NAMES = [
  'Factory 1',
  'Factory 2',
  'Factory 3',
  'Factory 4',
  'Bottom 1',
  'Bottom 2',
];
