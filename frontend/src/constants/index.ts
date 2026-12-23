export const INCOME_SOURCES = ["Gaji", "Freelance", "Bonus", "Bisnis", "Hadiah", "THR", "Lainnya"];

export const EXPENSE_CATEGORIES = [
  "Makanan",
  "Tempat Tinggal",
  "BBM",
  "Rokok",
  "Belanja",
  "Tagihan",
  "Kesehatan",
  "Hiburan",
  "Pendidikan",
  "Lainnya",
];

export const MONTH_LABELS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

export const PERIOD_OPTIONS = [
  { value: "month", label: "Bulan ini" },
  { value: "year", label: "Tahun ini" },
  { value: "today", label: "Hari ini" },
  { value: "custom", label: "Rentang tanggal" },
  { value: "all", label: "Semua waktu" },
] as const;
