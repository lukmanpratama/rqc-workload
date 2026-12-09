# Desain

Software industri: fungsional, mobile-first, mudah dibaca, entri data cepat.

## Token

Ada di `apps/web/src/styles/index.css`.

| Token | Pakai untuk |
| --- | --- |
| `brand` | Header navy |
| `accent`, `accent-soft` | Tombol utama, pilihan aktif, menu aktif, kartu Report Menu |
| `canvas`, `surface`, `line` | Latar dan pembatas |
| `ink`, `muted` | Teks |
| `ok`, `fail` (dan `-soft`) | Hanya untuk status |

## Aturan

- Target sentuh minimal 44px.
- Status selalu ditulis dengan kata, tidak hanya warna.
- Pembatas berupa garis; bayangan hanya untuk elemen yang melayang.
- Font sistem, tanpa unduhan font.
- Komponen dasar mengikuti pola shadcn/ui di `components/ui`. Ikon di `components/ui/icons.tsx`.
- Hindari gradient dekoratif, glassmorphism, kartu berlebihan, ikon tanpa fungsi,
  animasi yang tidak perlu, dan teks pemasaran.

## Navigasi

RQC: Home, History, Profile (tab bawah di mobile). Daily Checklist dibuka dari Home.
Navigasi Admin dibangun bersama modulnya.

## Daily Checklist

- Satu tab per Cell, satu panel buka-tutup per blok jam.
- Status blok: Belum dimulai, In Progress, Completed.
- Standard SOP: label "Follow SOP", hasil OK / NOT OK / NA, dan Remarks.
- Validation SOP: lencana "Validation SOP" dan label "Validation Result". Form Defect Finding
  dan upload foto hanya muncul saat hasilnya NOT OK.
- Isian tersimpan otomatis saat dipilih atau saat fokus pindah.
