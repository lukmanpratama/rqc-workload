// Disalin dari "RQC WORKLOAD CHECKLIST (FINAL).xlsx". Ubah di sini lalu jalankan
// `pnpm db:seed`. Checklist yang sudah dibuat tidak ikut berubah.
import type { ActivityType } from '@rqc/shared';

export interface TemplateActivity {
  code: string;
  title: string;
  type: ActivityType;
  details?: string[];
}

export interface TemplateBlock {
  startTime: string;
  endTime: string;
  area: string;
  activities: TemplateActivity[];
}

const standard = (code: string, title: string, details?: string[]): TemplateActivity => ({
  code,
  title,
  details,
  type: 'STANDARD',
});

const validation = (code: string, title: string): TemplateActivity => ({
  code,
  title,
  type: 'VALIDATION',
});

const MOLD_CHECKS = [
  standard('ASM-MOLD-BPM-HOT', 'Cek Mold BPM (Back Part Molding) Panas'),
  standard('ASM-MOLD-BPM-COLD', 'Cek Mold BPM (Back Part Molding) Dingin'),
  standard('ASM-MOLD-VAMP-HOT', 'Cek Mold Vamp Press - Panas'),
];

export const CHECKLIST_TEMPLATE: TemplateBlock[] = [
  {
    startTime: '07:00',
    endTime: '08:00',
    area: 'Morning Briefing',
    activities: [
      standard(
        'BRIEFING',
        'Morning Briefing & Roving QC menyiapkan MCS, BSOM and Swatch book, color window',
      ),
    ],
  },
  { startTime: '08:00', endTime: '09:00', area: 'Area Assembling', activities: MOLD_CHECKS },
  {
    startTime: '09:00',
    endTime: '10:00',
    area: 'Proses Cutting',
    activities: [
      standard(
        'CUT-MATERIAL',
        'Roving QC mengecek material yang akan dipotong sudah OK checking dan sudah ditempel sticker',
      ),
      standard('CUT-PROCESS', 'Roving QC mengecek proses Cutting sesuai dengan standar', [
        'Cutting Board harus diputar setiap 2 jam sekali, setiap 4 jam dibalik sesuai SOP (merah, biru, kuning & hijau)',
        'Permukaan cutting board harus rata dengan ketebalan minimal 2 cm',
        'Meja kerataan sebelum digunakan dicek menggunakan waterpass untuk memastikan meja tidak miring',
        'Cek cutting dies minimal 1 kali sehari atau saat pergantian model: sesuai pola/pattern dan tidak berkarat (WI Roving Cutting Dies PWI/QIP/P-02/IK-01)',
        'Skiving & Buffing harus sesuai dengan BSOM',
        'Hasil cutting tidak boleh berbulu (hairy), kotor, damage',
      ]),
      validation('CUT-VALIDATION', 'Validasi hasil cutting 10 pcs'),
    ],
  },
  {
    startTime: '10:00',
    endTime: '11:00',
    area: 'Proses Sewing',
    activities: [
      standard(
        'SEW-INSPECTION',
        'Roving QC melakukan inspeksi pada area sewing 2 kali sehari (sebelum dan sesudah istirahat)',
      ),
      standard('SEW-NEEDLE', 'Roving QC mengecek jarum yang digunakan (Groz Beckert)'),
      standard('SEW-NEEDLE-TYPE', 'Roving QC mengecek jenis jarum yang digunakan sesuai', [
        'Leather: Cutting Point',
        'Synthetic: Round Point',
      ]),
      standard('SEW-UPPER', 'Roving QC mengecek upper', [
        'Setiap mesin stitching harus dilengkapi dengan needle guard',
        'Jarak jahit (SPI) menyesuaikan standar spesifikasi proses dan model',
        'Kunci jahitan 3 langkah',
        'Tidak boleh ada jahit sambungan di area yang terbuka',
        'Tidak boleh ada benang panjang dan jahitan kendor',
      ]),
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
      standard(
        'ASM-BPFC',
        'Chemical & temperatur mengikuti standard BPFC model yang sedang jalan',
      ),
      validation('FIN-VALIDATION', 'Validasi di area Finishing 10 pasang sepatu'),
    ],
  },
];

export const FACTORY_NAMES = ['Factory 1', 'Factory 2', 'Factory 3', 'Factory 4'];
