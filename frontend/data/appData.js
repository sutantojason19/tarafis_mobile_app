/**
 * lists.js
 * --------
 * Centralized static option lists used across multiple form components.
 *
 * Each exported list follows the same structure:
 *   { label: string, value: string }
 *
 * These datasets help maintain consistent dropdown / picker options for:
 * - Jabatan (Job Positions)
 * - Regions
 * - Sales Names
 * - Visit Status
 * - Technician Names
 * - Quantity / Kuantitas
 *
 * Keeping all options in one file improves maintainability and avoids duplication.
 */

/**
 * jabatan
 * -------
 * List of job positions commonly encountered during hospital or customer visits.
 * Used in forms where user must select their role or the role of the respondent.
 */
export const jabatan = [
  { label: "Dokter", value: "dokter" },
  { label: "IGD", value: "igd" },
  { label: "Perawat", value: "perawat" },
  { label: "Perawat OK", value: "perawat_ok" },
  { label: "Kepala OK", value: "kepala_ok" },
  { label: "Farmasi", value: "farmasi" },
  { label: "Pembelian", value: "pembelian" },
  { label: "Pengadaan", value: "pengadaan" },
  { label: "PPK", value: "ppk" },
  { label: "Perawat Cathlab", value: "perawat_cathlab" },
  { label: "Kepala Cathlab", value: "kepala_cathlab" },
  { label: "Gudang", value: "gudang" },
  { label: "Direktur", value: "direktur" },
  { label: "Staff Manajemen", value: "staff_manajemen" },
  { label: "Owner", value: "owner" },
  { label: "Manajemen", value: "manajemen" },
  { label: "Teknisi", value: "teknisi" },
  { label: "Lainnya (Belum ada di daftar)", value: "lainnya" },
];

export const jumlah_user = [
  { label: "1", value: "1" },
  { label: "2", value: "2" },
  { label: "3", value: "3" },
  { label: "4", value: "4" },
  { label: "5", value: "5" },
]

/**
 * regions
 * -------
 * List of Indonesian regions / provinces for categorizing hospital or customer location.
 * Used in forms requiring regional classification of a visit.
 */
export const regions = [
  { label: "Jakarta", value: "jakarta" },
  { label: "Banten", value: "banten" },
  { label: "Jawa Barat", value: "jawa_barat" },
  { label: "Jawa Tengah", value: "jawa_tengah" },
  { label: "Jawa Timur", value: "jawa_timur" },
  { label: "Yogyakarta", value: "yogyakarta" },
  { label: "Sumatera", value: "sumatera" },
  { label: "Kalimantan", value: "kalimantan" },
  { label: "Sulawesi", value: "sulawesi" },
  { label: "NTT", value: "ntt" },
  { label: "NTB", value: "ntb" },
  { label: "Bali", value: "bali" },
];

/**
 * nama_sales
 * ----------
 * List of sales personnel names for selecting which salesperson handled the interaction.
 * Often used in CRM or activity-tracking forms.
 */
export const nama_sales = [
  { label: "Sophia", value: "sophia" },
  { label: "Alan", value: "alan" },
  { label: "Surya", value: "surya" },
  { label: "Nur", value: "nur" },
  { label: "Novi", value: "novi" },
  { label: "Budi", value: "budi" },
  { label: "Ronni", value: "ronni" },
  { label: "Revly", value: "revly" },
  { label: "Eko", value: "eko" },
  { label: "Dody", value: "dody" },
  { label: "Tanra", value: "tanra" },
  { label: "Ratna", value: "ratna" },
  { label: "Evie", value: "evie" },
  { label: "Nan", value: "nan" },
  { label: "Meidian", value: "meidian" },
  { label: "Indra", value: "indra" },
  { label: "Farhan", value: "farhan" },
  { label: "Adrian", value: "adrian" },
  { label: "Axel", value: "axel" },
  { label: "Lainnya (Belum Terdaftar)", value: "lainnya" },
];

/**
 * status_kunjungan
 * -----------------
 * Status options describing whether a customer or hospital contact was successfully met.
 */
export const status_kunjungan = [
  { label: "Bisa Ditemui", value: "bisa ditemui" },
  { label: "Tidak Bisa Ditemui", value: "tidak bisa ditemui" },
];

/**
 * nama_teknisi
 * -------------
 * List of technicians for selecting which technician handled service activities.
 */
export const nama_teknisi = [
  { label: "Vario", value: "vario" },
  { label: "Achmed", value: "achmed" },
  { label: "Ahsin", value: "ahsin" },
  { label: "Aldy", value: "aldy" },
  { label: "Lainnya", value: "lainnya" },
  { label: "Natan", value: "natan" },
];

/**
 * kuantitas_option
 * ----------------
 * Numerical options (1–15) commonly used for selecting quantity of items.
 * Useful for forms involving product deliveries, consumable usage, etc.
 */
export const kuantitas_option = [
  { label: "1", value: "1" },
  { label: "2", value: "2" },
  { label: "3", value: "3" },
  { label: "4", value: "4" },
  { label: "5", value: "5" },
  { label: "6", value: "6" },
  { label: "7", value: "7" },
  { label: "8", value: "8" },
  { label: "9", value: "9" },
  { label: "10", value: "10" },
  { label: "11", value: "11" },
  { label: "12", value: "12" },
  { label: "13", value: "13" },
  { label: "14", value: "14" },
  { label: "15", value: "15" },
  { label: "16", value: "16" },
  { label: "17", value: "17" },
  { label: "18", value: "18" },
  { label: "19", value: "19" },
  { label: "20", value: "20" },
];

export const foto_kegiatan_options = [
  { label: "1", value: "1" },
  { label: "2", value: "2" },
];

export const foto_daftar_options = [
  { label: "1", value: "1" },
  { label: "2", value: "2" },
  { label: "3", value: "3" },
  { label: "4", value: "4" },
  { label: "5", value: "5" },
];
