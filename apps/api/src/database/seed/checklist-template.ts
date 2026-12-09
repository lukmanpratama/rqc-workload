// Disalin dari "RQC WORKLOAD CHECKLIST (FINAL).xlsx". Ubah di sini lalu jalankan
// `pnpm db:seed`. Checklist yang sudah dibuat tidak ikut berubah.
//
// Morning Briefing (07.00-08.00) di Excel tidak punya kolom Follow SOP, jadi bukan point
// dan tidak ada di sini; teksnya (MORNING_BRIEFING di @rqc/shared) hanya ditampilkan
// sebagai catatan di web.
import type { ActivityType } from '@rqc/shared';

export interface TemplateActivity {
  code: string;
  title: string;
  type: ActivityType;
}

export interface TemplateBlock {
  startTime: string;
  endTime: string;
  area: string;
  activities: TemplateActivity[];
}

const standard = (code: string, title: string): TemplateActivity => ({
  code,
  title,
  type: 'STANDARD',
});

const validation = (code: string, title: string): TemplateActivity => ({
  code,
  title,
  type: 'VALIDATION',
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
      standard('CUT-BOARD-FLAT', 'Permukaan cutting board harus rata dengan ketebalan minimal 2 cm'),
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
      standard(
        'ASM-BPFC',
        'Chemical & temperatur mengikuti standard BPFC model yang sedang jalan',
      ),
      validation('FIN-VALIDATION', 'Validasi di area Finishing 10 pasang sepatu'),
    ],
  },
];

export const FACTORY_NAMES = ['Factory 1', 'Factory 2', 'Factory 3', 'Factory 4'];
