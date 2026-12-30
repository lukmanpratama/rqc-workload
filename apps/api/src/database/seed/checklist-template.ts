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

const rcStandard = (code: string, title: string, process: string): TemplateActivity => ({
  code,
  title,
  type: 'STANDARD',
  process,
});

const rcValidation = (code: string, title: string, process: string): TemplateActivity => ({
  code,
  title,
  type: 'VALIDATION',
  process,
});

/** Template dari "RQC Bottom - Compound Rolling Checklist.xlsx". */
export const ROLLING_COMPOUND_CHECKLIST_TEMPLATE: TemplateBlock[] = [
  {
    checklistType: 'BOTTOM_ROLLING_COMPOUND',
    startTime: '07:00',
    endTime: '09:00',
    area: 'Rolling Compound',
    activities: [
      rcStandard(
        'RC-07-CONFORM',
        'RQC menyiapkan Conform outsole yang sudah sign QIP & prod dan masih berlaku',
        'Persiapan',
      ),
      rcStandard('RC-07-MD', 'RQC Kalibrasi mesin Metal Detektor sesuai dengan SOP', 'Persiapan'),
      rcStandard(
        'RC-07-COLOR',
        'RQC mengecheck color sample komponen rubber produksi, samakan dengan conform rubber sesuai dengan material yang jalan',
        'Persiapan',
      ),
      rcStandard(
        'RC-07-WH-STD',
        'RQC mengecheck Kondisi fasilitas gudang material sesuai standar (kering, bersih, rapi, berventilasi, jauh dari sumber panas dan api)',
        'Warehouse',
      ),
      rcStandard(
        'RC-07-WH-LABEL',
        'RQC mengecheck Material dilengkapi label yang berisi informasi waktu kadaluwarsa di stiker sesuai SOP',
        'Warehouse',
      ),
      rcStandard(
        'RC-07-WH-CHEM',
        'RQC mengecheck Chemical diletakkan diatas pallet untuk menghindari kontaminasi/tercampur',
        'Warehouse',
      ),
      rcStandard(
        'RC-07-WH-FIFO',
        'RQC mengecheck Pengambilan material berdasarkan FIFO dan storage diatas palet plastik',
        'Warehouse',
      ),
      rcStandard(
        'RC-07-WH-MSDS',
        'RQC mengecheck Data inventory warehouse dan MSDS & CSDS tersedia',
        'Warehouse',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_ROLLING_COMPOUND',
    startTime: '09:00',
    endTime: '10:00',
    area: 'Rolling Compound',
    activities: [
      rcStandard(
        'RC-09-FORMULA-APP',
        'RQC mengecheck Formula yang dipakai sudah approval by adidas',
        'Penimbangan',
      ),
      rcStandard(
        'RC-09-FORMULA-CHK',
        'RQC mengecheck Formula yang ditimbang sesuai dengan checklist ( approval adidas )',
        'Penimbangan',
      ),
      rcStandard(
        'RC-09-SCALE-COND',
        'RQC mengecheck kondisi mesin timbangan harus bersih, ditempatkan dipermukaan yang rata',
        'Penimbangan',
      ),
      rcStandard(
        'RC-09-SCALE-CAL',
        'RQC mengecheck Monthly internal kalibrasi timbangan oleh tim lab diupdate pada laporan kalibrasi sesuai SOP',
        'Penimbangan',
      ),
      rcStandard(
        'RC-09-LABEL-MAT',
        'RQC mengecheck Material dan pigmen yang sudah ditimbang diberi label sesuai dengan jenis material',
        'Penimbangan',
      ),
      rcStandard(
        'RC-09-SCALE-RND',
        'RQC melakukan random Kalibrasi hasil timbangan yang sudah ada di rack per 1 material/polybag',
        'Penimbangan',
      ),
      rcStandard(
        'RC-09-BANB-NR',
        'RQC mengecheck Penyimpanan natural rubber minimal 8 jam dan max 2 hari sebelum mixing sesuai SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-09-BANB-FILLER',
        'RQC mengecheck Penambahan filler 2 langkah terimplementasi sesuai SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-09-BANB-CHEM',
        'RQC mengecheck Chemical Tambahan kedalam kneader sesuai SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-09-BANB-POLY',
        'RQC mengecheck Pembungkus Polymer (karet) dipisahkan dan tidak dimasukan selama mixing untuk clear rubber sesuai dengan SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-09-BANB-RAM',
        'RQC mengecheck Tekanan Ram (arah jarum) sesuai dengan SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-09-BANB-LEAK',
        'RQC mengecheck Mesin kneader harus terbebas dari segala kebocoran',
        'Banburry',
      ),
      rcStandard(
        'RC-09-BANB-TEMP',
        'RQC mengecheck Temperatur batch dengan memasukkan termocouple kedalam batch sesuai dengan SOP',
        'Banburry',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_ROLLING_COMPOUND',
    startTime: '10:00',
    endTime: '11:00',
    area: 'Rolling Compound',
    activities: [
      rcStandard(
        'RC-10-ROLLER-CLEAN',
        'RQC mengecheck Roller dan pan/tempat bahan bersih dan bebas kontaminasi',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-10-ACCEL',
        'RQC mengecheck Accelerator, sulfur dan pigment di packing secara terpisah dan harus dihitung dengan benar (timbangan) sesuai SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-10-SCRAP-ORIG',
        'RQC mengecheck Scrap hanya boleh ditambahkan pada compound asli untuk formula dan warna yang sama',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-10-RECYCLE',
        'RQC mengecheck penambahan material Max 50% recycle material dari diet-cut dengan max 5% scrap dari pre-pressing midplate ( if needed )',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-10-COOLING',
        'RQC mengecheck Waktu maximum penyimpanan scrap dalam cooling room (max. 25˚C) dengan waktu 3-6 hari sesuai SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-10-ROLLER-TEMP',
        'RQC mengecheck temperatur roller sesuai SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-10-ANTITACK',
        'RQC mengecheck Anti-tack agent diisi ulang atau diubah sesuai dengan SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-10-STACK',
        'RQC mengecheck Rubber Sheet ditumpuk per bacth dan diberi label dan temperatur rubber di bawah 50˚C',
        'Rolling Compound',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_ROLLING_COMPOUND',
    startTime: '11:00',
    endTime: '12:00',
    area: 'Rolling Compound',
    activities: [
      rcStandard(
        'RC-11-RHEO',
        'RQC mengecheck hasil report test Rheometer sudah OK dari tim Lab',
        'Rubber Sheet',
      ),
      rcStandard(
        'RC-11-THICK',
        'RQC mengecheck ketebalan thickness by model sesuai dengan SOP',
        'Rubber Sheet',
      ),
      rcValidation(
        'RC-11-SHEET-VAL',
        'RQC Random check rubber sheet per batch minimum 5 sheet',
        'Rubber Sheet',
      ),
      rcStandard(
        'RC-11-CUT-DIES',
        'RQC mengecheck Cutting dies tidak berubah bentuk harus tajam dan samakan dengan pattern',
        'Cutting',
      ),
      rcStandard(
        'RC-11-CUT-BOARD',
        'RQC mengecheck Cutting Board harus bersih, licin dan tidak ada air',
        'Cutting',
      ),
      rcStandard(
        'RC-11-CUT-LAYER',
        'RQC mengecheck Jumlah Lapisan rubber sheet maximal 4 lembar',
        'Cutting',
      ),
      rcStandard(
        'RC-11-CUT-LABEL',
        'RQC mengecheck Rubber sheet harus di beri label yang benar setelah cutting (model/article name, size, curing time)',
        'Cutting',
      ),
      rcValidation(
        'RC-11-CUT-VAL',
        'RQC melakukan Random check hasil cutting 5 sheet',
        'Cutting',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_ROLLING_COMPOUND',
    startTime: '13:00',
    endTime: '14:00',
    area: 'Rolling Compound',
    activities: [
      rcStandard(
        'RC-13-CONFORM',
        'RQC menyiapkan Conform outsole yang sudah sign QIP & prod dan masih berlaku',
        'Persiapan',
      ),
      rcStandard(
        'RC-13-MD',
        'RQC mengecheck Kalibrasi mesin Metal Detektor sesuai dengan SOP',
        'Persiapan',
      ),
      rcStandard(
        'RC-13-COLOR',
        'RQC mengecheck sample color komponen rubber sesuai dengan material yang jalan',
        'Persiapan',
      ),
      rcStandard(
        'RC-13-LABEL-MAT',
        'RQC mengecheck Material dan pigmen yang sudah ditimbang diberi label sesuai dengan jenis material',
        'Penimbangan',
      ),
      rcStandard(
        'RC-13-SCALE-RND',
        'RQC melakukan random Kalibrasi hasil timbangan yang sudah ada di rack per 1 material/polybag',
        'Penimbangan',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_ROLLING_COMPOUND',
    startTime: '14:00',
    endTime: '15:00',
    area: 'Rolling Compound',
    activities: [
      rcStandard(
        'RC-14-BANB-NR',
        'RQC mengecheck Penyimpanan natural rubber minimal 8 jam dan max 2 hari sebelum mixing sesuai SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-14-BANB-FILLER',
        'RQC mengecheck Penambahan filler 2 langkah terimplementasi sesuai SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-14-BANB-CHEM',
        'RQC mengecheck Chemical Tambahan kedalam kneader sesuai SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-14-BANB-POLY',
        'RQC mengecheck Pembungkus Polymer (karet) dipisahkan dan tidak dimasukan selama mixing untuk clear rubber sesuai dengan SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-14-BANB-RAM',
        'RQC mengecheck Tekanan Ram (arah jarum) sesuai dengan SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-14-BANB-LEAK',
        'RQC mengecheck Mesin kneader harus terbebas dari segala kebocoran',
        'Banburry',
      ),
      rcStandard(
        'RC-14-BANB-TEMP',
        'RQC mengecheck Temperatur batch dengan memasukkan termocouple kedalam batch sesuai dengan SOP',
        'Banburry',
      ),
      rcStandard(
        'RC-14-ROLLER-CLEAN',
        'RQC mengecheck Roller dan pan/tempat bahan bersih dan bebas kontaminasi',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-14-ACCEL',
        'RQC mengecheck Accelerator, sulfur dan pigment di packing secara terpisah dan harus dihitung dengan benar (timbangan) sesuai SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-14-SCRAP-ORIG',
        'RQC mengecheck Scrap hanya boleh ditambahkan pada compound asli untuk formula dan warna yang sama',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-14-RECYCLE',
        'RQC mengecheck penambahan material Max 50% recycle material dari diet-cut dengan max 5% scrap dari pre-pressing midplate ( if needed )',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-14-COOLING',
        'RQC mengecheck Waktu maximum penyimpanan scrap dalam cooling room (max. 25˚C) dengan waktu 3-6 hari sesuai SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-14-ROLLER-TEMP',
        'RQC mengecheck temperatur roller sesuai SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-14-ANTITACK',
        'RQC mengecheck Anti-tack agent diisi ulang atau diubah sesuai dengan SOP',
        'Rolling Compound',
      ),
      rcStandard(
        'RC-14-STACK',
        'RQC mengecheck Rubber Sheet ditumpuk per bacth dan diberi label dan temperatur rubber di bawah 50˚C',
        'Rolling Compound',
      ),
    ],
  },
  {
    checklistType: 'BOTTOM_ROLLING_COMPOUND',
    startTime: '15:00',
    endTime: '16:00',
    area: 'Rolling Compound',
    activities: [
      rcStandard(
        'RC-15-RHEO',
        'RQC mengecheck hasil report test Rheometer sudah OK dari tim Lab',
        'Rubber Sheet',
      ),
      rcStandard(
        'RC-15-THICK',
        'RQC mengecheck ketebalan thickness by model sesuai dengan SOP',
        'Rubber Sheet',
      ),
      rcValidation(
        'RC-15-SHEET-VAL',
        'RQC Random check rubber sheet per batch minimum 5 sheet',
        'Rubber Sheet',
      ),
      rcStandard(
        'RC-15-CUT-DIES',
        'RQC mengecheck Cutting dies tidak berubah bentuk harus tajam dan samakan dengan pattern',
        'Cutting',
      ),
      rcStandard(
        'RC-15-CUT-BOARD',
        'RQC mengecheck Cutting Board harus bersih, licin dan tidak ada air',
        'Cutting',
      ),
      rcStandard(
        'RC-15-CUT-LAYER',
        'RQC mengecheck Jumlah Lapisan rubber sheet maximal 4 lembar',
        'Cutting',
      ),
      rcStandard(
        'RC-15-CUT-LABEL',
        'RQC mengecheck Rubber sheet harus di beri label yang benar setelah cutting (model/article name, size, curing time)',
        'Cutting',
      ),
      rcValidation(
        'RC-15-CUT-VAL',
        'RQC melakukan Random check hasil cutting 5 sheet',
        'Cutting',
      ),
    ],
  },
];

const ihStandard = (code: string, title: string, process: string): TemplateActivity => ({
  code,
  title,
  type: 'STANDARD',
  process,
});

const ihValidation = (code: string, title: string, process: string): TemplateActivity => ({
  code,
  title,
  type: 'VALIDATION',
  process,
});

/** Template dari "RQC Nosew.xlsx". */
export const INHOUSE_NOSEW_CHECKLIST_TEMPLATE: TemplateBlock[] = [
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '07:00',
    endTime: '08:00',
    area: 'Nosew',
    activities: [
      ihStandard(
        'NW-07-MCS',
        'RQC menyiapkan MCS, BSOM dan Swatchbbok CFM Color Sample sesuai dengan model yang jalan',
        'Persiapan',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '08:00',
    endTime: '09:00',
    area: 'Nosew',
    activities: [
      ihStandard(
        'NW-08-MAT',
        'RQC Mengecheck material yang akan dipotong sudah OK checking dan sudah ditempel sticker',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-08-TABLE',
        'RQC melakukan check Meja Kerataan sebelum digunakan terlebih dahulu menggunakan waterpass untuk memastikan meja tidak miring',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-08-DIES',
        'RQC melakukan pengecekan cutting dies yang akan digunakan min.1 kali sehari atau saat pergantian model, Cutting dies harus sesai dengan pola/pattern, tidak bekarat, pouching tajam. Mengacu pada WI Roving Cutting Dies (PWI/QIP/P-02/IK-01)',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-08-BOARD-ROT',
        'RQC check Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (Merah, Biru, Kuning & Hijau)',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-08-BOARD-FLAT',
        'RQC Check Permukaan Cutting board harus rata dengan ketebalan minimal 2 cm',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-08-CUT-RES',
        'RQC validasi tiap komponen per mesin Hasil Cutting tidak boleh berbulu (Hariy), kotor, damage',
        'Cutting Before Nosew',
      ),
      ihValidation(
        'NW-08-CUT-VAL',
        'RQC Random Validasi Hasil Cutting 10 pcs',
        'Cutting Before Nosew',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '09:00',
    endTime: '10:00',
    area: 'Nosew',
    activities: [
      ihStandard('NW-09-MCS', 'RQC menyiapkan MCS, BSOM dan Color Swatch Book', 'Nosew Process'),
      ihStandard(
        'NW-09-MOLD',
        'RQC dengan Team Lab inhouse melakukan Check Mold Nosew, Slycone Nosew, dan kertas api tidak damage/Kontaminasi',
        'Nosew Process',
      ),
      ihStandard(
        'NW-09-ATTACH',
        'RQC melakukan Check Proses attaching component',
        'Nosew Process',
      ),
      ihStandard(
        'NW-09-TEMP-HOT',
        'RQC dengan Team Lab Check Temperature Machine Nosew - Panas Sesuai SOP (Down,Top)',
        'Nosew Process',
      ),
      ihStandard(
        'NW-09-TEMP-COLD',
        'RQC dengan Team Lab Check Surfcae Temperature Machine Nosew - Dingin Sesuai SOP (Down,Top)',
        'Nosew Process',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '10:00',
    endTime: '11:00',
    area: 'Nosew',
    activities: [
      ihStandard(
        'NW-10-PRESSURE',
        'RQC dengan Team Lab Check Pressure Machine Nosew - Preassure Sesuai SOP',
        'Nosew Process',
      ),
      ihStandard(
        'NW-10-TIMER',
        'RQC dengan Team Lab Check Timer Nosew - Timmer sesuai SOP',
        'Nosew Process',
      ),
      ihStandard(
        'NW-10-PATTERN',
        'Checking Pattern before Nosew (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Nosew Process',
      ),
      ihValidation(
        'NW-10-VAL-MACH',
        'RQC ValidasiKomponen setiap Mesin 10 PCS',
        'Nosew Process',
      ),
      ihValidation(
        'NW-10-VAL-TQC',
        'RQC Check Random Validasi after TQC 10 PCS',
        'Nosew Process',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '11:00',
    endTime: '11:30',
    area: 'Nosew',
    activities: [
      ihStandard(
        'NW-11-MAT',
        'RQC Mengecheck material yang akan dipotong sudah OK checking QC Nosew dan sudah ada tanda pass QC',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-11-TABLE',
        'RQC Check Meja Kerataan sebelum digunakan sesuai dicheck terlebih dahulu menggunakan waterpass untuk memastikan meja tidak miring',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-11-DIES',
        'RQC melakukan pengecekan cutting dies yang akan digunakan min.1 kali sehari atau saat pergantian model, Cutting dies harus sesai dengan pola/pattern, tidak bekarat, pouching tajam. Mengacu pada WI Roving Cutting Dies (PWI/QIP/P-02/IK-01)',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-11-BOARD-ROT',
        'RQC Check Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (Merah, Biru, Kuning & Hijau)',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-11-BOARD-FLAT',
        'RQC Check Permukaan Cutting board harus rata dengan ketebalan minimal 2 cm',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-11-CUT-RES',
        'RQC Check Hasil Cutting tiap mesin tidak boleh berbulu (Hariy), kotor, damage,shrinkage',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-11-PATTERN',
        'RQC Checking Pattern after Nosew (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Re-Cutting After Nosew',
      ),
      ihValidation(
        'NW-11-CUT-VAL',
        'RQC Check Validasi Hasil Cutting 10 pcs',
        'Re-Cutting After Nosew',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '12:30',
    endTime: '13:30',
    area: 'Nosew',
    activities: [
      ihStandard(
        'NW-12-MAT',
        'RQC Mengecheck material yang akan dipotong sudah OK checking dan sudah ditempel sticker',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-12-TABLE',
        'RQC melakukan check Meja Kerataan sebelum digunakan terlebih dahulu menggunakan waterpass untuk memastikan meja tidak miring',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-12-DIES',
        'RQC melakukan pengecekan cutting dies yang akan digunakan min.1 kali sehari atau saat pergantian model, Cutting dies harus sesai dengan pola/pattern, tidak bekarat, pouching tajam. Mengacu pada WI Roving Cutting Dies (PWI/QIP/P-02/IK-01)',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-12-BOARD-ROT',
        'RQC check Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (Merah, Biru, Kuning & Hijau)',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-12-BOARD-FLAT',
        'RQC Check Permukaan Cutting board harus rata dengan ketebalan minimal 2 cm',
        'Cutting Before Nosew',
      ),
      ihStandard(
        'NW-12-CUT-RES',
        'RQC validasi tiap komponen per mesin Hasil Cutting tidak boleh berbulu (Hariy), kotor, damage',
        'Cutting Before Nosew',
      ),
      ihValidation(
        'NW-12-CUT-VAL',
        'RQC Random Validasi Hasil Cutting 10 pcs',
        'Cutting Before Nosew',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '13:30',
    endTime: '14:30',
    area: 'Nosew',
    activities: [
      ihStandard('NW-13-MCS', 'RQC menyiapkan MCS, BSOM dan Color Swatch Book', 'Nosew Process'),
      ihStandard(
        'NW-13-MOLD',
        'RQC dengan Team Lab inhouse melakukan Check Mold Nosew, Slycone Nosew, dan kertas api tidak damage/Kontaminasi',
        'Nosew Process',
      ),
      ihStandard(
        'NW-13-ATTACH',
        'RQC melakukan Check Proses attaching component',
        'Nosew Process',
      ),
      ihStandard(
        'NW-13-TEMP-HOT',
        'RQC dengan Team Lab Check Temperature Machine Nosew - Panas Sesuai SOP (Down,Top)',
        'Nosew Process',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '14:30',
    endTime: '15:30',
    area: 'Nosew',
    activities: [
      ihStandard(
        'NW-14-TEMP-COLD',
        'RQC dengan Team Lab Check Surfcae Temperature Machine Nosew - Dingin Sesuai SOP (Down,Top)',
        'Nosew Process',
      ),
      ihStandard(
        'NW-14-PRESSURE',
        'RQC dengan Team Lab Check Pressure Machine Nosew - Preassure Sesuai SOP',
        'Nosew Process',
      ),
      ihStandard(
        'NW-14-TIMER',
        'RQC dengan Team Lab Check Timer Nosew - Timmer sesuai SOP',
        'Nosew Process',
      ),
      ihStandard(
        'NW-14-PATTERN',
        'Checking Pattern before Nosew (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Nosew Process',
      ),
      ihValidation(
        'NW-14-VAL-MACH',
        'RQC ValidasiKomponen setiap Mesin 10 PCS',
        'Nosew Process',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_NOSEW',
    startTime: '15:30',
    endTime: '16:00',
    area: 'Nosew',
    activities: [
      ihValidation(
        'NW-15-VAL-TQC',
        'RQC Check Random Validasi after TQC 10 PCS',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-15-MAT',
        'RQC Mengecheck material yang akan dipotong sudah OK checking QC Nosew dan sudah ada tanda pass QC',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-15-TABLE',
        'RQC Check Meja Kerataan sebelum digunakan sesuai dicheck terlebih dahulu menggunakan waterpass untuk memastikan meja tidak miring',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-15-DIES',
        'RQC melakukan pengecekan cutting dies yang akan digunakan min.1 kali sehari atau saat pergantian model, Cutting dies harus sesai dengan pola/pattern, tidak bekarat, pouching tajam. Mengacu pada WI Roving Cutting Dies (PWI/QIP/P-02/IK-01)',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-15-BOARD-ROT',
        'RQC Check Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (Merah, Biru, Kuning & Hijau)',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-15-BOARD-FLAT',
        'RQC Check Permukaan Cutting board harus rata dengan ketebalan minimal 2 cm',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-15-CUT-RES',
        'RQC Check Hasil Cutting tiap mesin tidak boleh berbulu (Hariy), kotor, damage,shrinkage',
        'Re-Cutting After Nosew',
      ),
      ihStandard(
        'NW-15-PATTERN',
        'RQC Checking Pattern after Nosew (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Re-Cutting After Nosew',
      ),
      ihValidation(
        'NW-15-CUT-VAL',
        'RQC Check Validasi Hasil Cutting 10 pcs',
        'Re-Cutting After Nosew',
      ),
    ],
  },
];

/** Template dari "RQC Printing.xlsx". */
export const INHOUSE_PRINTING_CHECKLIST_TEMPLATE: TemplateBlock[] = [
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '07:00',
    endTime: '08:00',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-07-MCS',
        'RQC menyiapkan MCS, BSOM dan Swatchbook CFM Color Sample sesuai dengan model yang jalan',
        'Persiapan',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '08:00',
    endTime: '09:00',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-08-MAT',
        'RQC Memastikan material sudah sesuai dengan MCS Swatchbook CFM Color sample',
        'Printing',
      ),
      ihStandard(
        'PR-08-DOC',
        'RQC Checking Kelengkapan Dokumen & Approved Sample di Line (SOP proses printing,Visual Standart, EVS/SQS sesuai dengan model yang jalan)',
        'Printing',
      ),
      ihStandard(
        'PR-08-PATTERN',
        'RQC Checking Pattern (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Printing',
      ),
      ihStandard(
        'PR-08-COLOR',
        'RQC Check conformation color mixing per meja harus sesuai dengan Model MCS yang jalan',
        'Printing',
      ),
      ihStandard(
        'PR-08-SCREEN',
        'RQC Checking Screen / Mesh Printing (Tidak sobek, tidak mampet, logo/tulisan jelas, tension kencang)',
        'Printing',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '09:00',
    endTime: '10:00',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-09-POS',
        'RQC Randomly Checking Posisi / Registrasi Printing (Tidak geser, tidak miring, sesuai marking pattern)',
        'Printing',
      ),
      ihStandard(
        'PR-09-RES',
        'RQC Checking Hasil Printing di Line (Warna sesuai CFM, tidak belang, tidak bleber, tidak ada pinhole)',
        'Printing',
      ),
      ihStandard(
        'PR-09-OVEN',
        'RQC dengan Team Lab Checking Parameter Oven Conditioning (Suhu dan waktu sesuai standar model yang jalan)',
        'Printing',
      ),
      ihValidation('PR-09-VAL', 'RQC Validation 10 Pcs setelah pass TQC', 'Printing'),
    ],
  },
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '10:00',
    endTime: '11:30',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-10-DIES',
        'RQC melakukan pengecekan cutting dies yang akan digunakan min.1 kali sehari atau saat pergantian model, Cutting dies harus sesai dengan pola/pattern, tidak bekarat, pouching tajam. Mengacu pada WI Roving Cutting Dies (PWI/QIP/P-02/IK-01)',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-10-MAT',
        'RQC Mengecheck material yang akan dipotong sudah OK checking dan sudah ditempel sticker',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-10-BOARD-ROT',
        'RQC Check Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (Merah, Biru, Kuning & Hijau)',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-10-BOARD-FLAT',
        'RQC Permukaan Cutting board harus rata dengan ketebalan minimal 2 cm',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-10-TABLE',
        'RQC Check Meja Kerataan sebelum digunakan sesuai dicheck terlebih dahulu menggunakan waterpass untuk memastikan meja tidak miring',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-10-CUT-RES',
        'RQC Hasil Cutting tidak boleh berbulu (Hariy), kotor, damage',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-10-BUNDLE',
        'RQC Checking Hasil Re-Cutting Sudah Dibundle per Size & Diberi Label (Style, size, warna, jumlah, tidak tercampur size lain)',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-10-STORE',
        'RQC Checking Penyimpanan Cutting Dies Setelah Digunakan (Dies dibersihkan, diberi label model-size, disimpan di rak dies, tidak ditumpuk)',
        'Re-Cutting Printing',
      ),
      ihValidation(
        'PR-10-CUT-VAL',
        'RQC Validasi Hasil Cutting 10 pcs',
        'Re-Cutting Printing',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '12:30',
    endTime: '13:30',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-12-MAT',
        'RQC Memastikan material sudah sesuai dengan MCS Swatchbook CFM Color sample',
        'Printing',
      ),
      ihStandard(
        'PR-12-DOC',
        'RQC Checking Kelengkapan Dokumen & Approved Sample di Line (SOP proses printing,Visual Standart, EVS/SQS sesuai dengan model yang jalan)',
        'Printing',
      ),
      ihStandard(
        'PR-12-PATTERN',
        'RQC Checking Pattern (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Printing',
      ),
      ihStandard(
        'PR-12-COLOR',
        'RQC Check conformation color mixing per meja harus sesuai dengan Model MCS yang jalan',
        'Printing',
      ),
      ihStandard(
        'PR-12-SCREEN',
        'RQC Checking Screen / Mesh Printing (Tidak sobek, tidak mampet, logo/tulisan jelas, tension kencang)',
        'Printing',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '13:30',
    endTime: '14:30',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-13-POS',
        'RQC Randomly Checking Posisi / Registrasi Printing (Tidak geser, tidak miring, sesuai marking pattern)',
        'Printing',
      ),
      ihStandard(
        'PR-13-RES',
        'RQC Checking Hasil Printing di Line (Warna sesuai CFM, tidak belang, tidak bleber, tidak ada pinhole)',
        'Printing',
      ),
      ihStandard(
        'PR-13-OVEN',
        'RQC dengan Team Lab Checking Parameter Oven Conditioning (Suhu dan waktu sesuai standar model yang jalan)',
        'Printing',
      ),
      ihValidation('PR-13-VAL', 'RQC Validation 10 Pcs setelah pass TQC', 'Printing'),
    ],
  },
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '14:30',
    endTime: '15:30',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-14-DIES',
        'RQC melakukan pengecekan cutting dies yang akan digunakan min.1 kali sehari atau saat pergantian model, Cutting dies harus sesai dengan pola/pattern, tidak bekarat, pouching tajam. Mengacu pada WI Roving Cutting Dies (PWI/QIP/P-02/IK-01)',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-14-MAT',
        'RQC Mengecheck material yang akan dipotong sudah OK checking dan sudah ditempel sticker',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-14-BOARD-ROT',
        'RQC Check Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (Merah, Biru, Kuning & Hijau)',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-14-BOARD-FLAT',
        'RQC Permukaan Cutting board harus rata dengan ketebalan minimal 2 cm',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-14-TABLE',
        'RQC Check Meja Kerataan sebelum digunakan sesuai dicheck terlebih dahulu menggunakan waterpass untuk memastikan meja tidak miring',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-14-CUT-RES',
        'RQC Hasil Cutting tidak boleh berbulu (Hariy), kotor, damage',
        'Re-Cutting Printing',
      ),
      ihStandard(
        'PR-14-BUNDLE',
        'RQC Checking Hasil Re-Cutting Sudah Dibundle per Size & Diberi Label (Style, size, warna, jumlah, tidak tercampur size lain)',
        'Re-Cutting Printing',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_PRINTING',
    startTime: '15:30',
    endTime: '16:00',
    area: 'Printing',
    activities: [
      ihStandard(
        'PR-15-STORE',
        'RQC Checking Penyimpanan Cutting Dies Setelah Digunakan (Dies dibersihkan, diberi label model-size, disimpan di rak dies, tidak ditumpuk)',
        'Re-Cutting Printing',
      ),
      ihValidation(
        'PR-15-CUT-VAL',
        'RQC Validasi Hasil Cutting 10 pcs',
        'Re-Cutting Printing',
      ),
    ],
  },
];

/** Template dari "RQC HF Welding.xlsx". */
export const INHOUSE_HF_WELDING_CHECKLIST_TEMPLATE: TemplateBlock[] = [
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '07:00',
    endTime: '08:00',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-07-MCS',
        'RQC menyiapkan MCS, BSOM dan Swatchbook CFM Color Sample sesuai dengan model yang jalan',
        'Persiapan',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '08:00',
    endTime: '09:00',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-08-MAT',
        'RQC Memastikan material sudah sesuai dengan MCS Swatchbook CFM Color sample',
        'Emboss',
      ),
      ihStandard(
        'HF-08-DOC',
        'RQC Checking Kelengkapan Dokumen & Approved Sample di Line (SOP proses emboss,Visual Standart, EVS/SQS sesuai dengan model yang jalan)',
        'Emboss',
      ),
      ihStandard(
        'HF-08-MOLD-STORE',
        'RQC Checking Labeling & Penyimpanan Mould (Label Model size, mould disimpan di rak sesuai tempatnya, tidak ditumpuk)',
        'Emboss',
      ),
      ihStandard(
        'HF-08-TEMP',
        'RQC dengan Team Lab inhouse Check Temperature Mesin - Panas sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-08-HF-TIMER',
        'RQC dengan Team Lab inhouse Check HF Timer - Timer Sesuai SOP',
        'Emboss',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '09:00',
    endTime: '10:00',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-09-AIR-TIMER',
        'RQC dengan Team Lab inhouse Check Air Timer - Timer Sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-09-AMP',
        'RQC dengan Team Lab inhouse Checking Amphere - Amphere sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-09-PRESS-TOP',
        'RQC dengan Team Lab inhouse Check Preassure Atas - Preassure sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-09-PRESS-BOT',
        'RQC dengan Team Lab inhouse Check Preassure Bawah - Preassure sesuai SOP',
        'Emboss',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '10:00',
    endTime: '11:30',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-10-MOLD-FLAT',
        'RQC dengan Team Lab inhouse Check Kerataan MOLD per line sesuai model yang jalan',
        'Emboss',
      ),
      ihValidation(
        'HF-10-VAL-MACH',
        'RQC Check Validation tiap mesin Komponen 10 PCS',
        'Emboss',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '12:30',
    endTime: '13:30',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-12-PATTERN',
        'RQC Checking Pattern (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Emboss',
      ),
      ihValidation(
        'HF-12-VAL-TQC',
        'RQC Checking validation After TQC 10 Pcs',
        'Emboss',
      ),
      ihStandard(
        'HF-12-TEMP',
        'RQC dengan Team Lab inhouse Check Temperature Mesin - Panas sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-12-HF-TIMER',
        'RQC dengan Team Lab inhouse Check HF Timer - Timer Sesuai SOP',
        'Emboss',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '13:30',
    endTime: '14:30',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-13-AIR-TIMER',
        'RQC dengan Team Lab inhouse Check Air Timer - Timer Sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-13-AMP',
        'RQC dengan Team Lab inhouse Checking Amphere - Amphere sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-13-PRESS-TOP',
        'RQC dengan Team Lab inhouse Check Preassure Atas - Preassure sesuai SOP',
        'Emboss',
      ),
      ihStandard(
        'HF-13-PRESS-BOT',
        'RQC dengan Team Lab inhouse Check Preassure Bawah - Preassure sesuai SOP',
        'Emboss',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '14:30',
    endTime: '15:30',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-14-MOLD-FLAT',
        'RQC dengan Team Lab inhouse Check Kerataan MOLD',
        'Emboss',
      ),
      ihValidation(
        'HF-14-VAL-MACH',
        'RQC Validation Komponen tiap mesin 10 PCS',
        'Emboss',
      ),
    ],
  },
  {
    checklistType: 'INHOUSE_HF_WELDING',
    startTime: '15:30',
    endTime: '16:00',
    area: 'HF Welding',
    activities: [
      ihStandard(
        'HF-15-PATTERN',
        'RQC Checking Pattern (Pattern tidak patah, tidak terkontaminasi, visual ID Grouping size tersedia)',
        'Emboss',
      ),
      ihValidation(
        'HF-15-VAL-TQC',
        'RQC Checking validation After TQC 10 Pcs',
        'Emboss',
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
  'Inhouse',
];
