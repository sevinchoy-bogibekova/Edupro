/** To'lov va oy nomlari uchun umumiy yordamchi funksiyalar. */

export const UZ_MONTHS: Record<string, string> = {
  "01": "Yanvar",
  "02": "Fevral",
  "03": "Mart",
  "04": "Aprel",
  "05": "May",
  "06": "Iyun",
  "07": "Iyul",
  "08": "Avgust",
  "09": "Sentyabr",
  "10": "Oktyabr",
  "11": "Noyabr",
  "12": "Dekabr",
};

/** "2026-09" -> "Sentyabr 2026" */
export function formatMonth(month?: string | null): string {
  if (!month) return "—";
  const [year, m] = String(month).split("-");
  if (!year || !m) return String(month);
  return `${UZ_MONTHS[m] || m} ${year}`;
}

export type PaymentLike = {
  status?: string | null;
  amount?: number | null;
  paidAmount?: number | null;
  remaining?: number | null;
};

/** To'langan summa. `paid` holatida eski yozuvlarda paidAmount=NULL bo'lsa ham
 * jami summani to'langan deb hisoblaymiz. */
export function paidAmountOf(payment: PaymentLike): number {
  const amount = Number(payment.amount ?? 0);
  const paid = Number(payment.paidAmount ?? 0);
  if (payment.status === "paid") return amount;
  if (payment.status === "partial") return Math.min(Math.max(paid, 0), amount);
  return Math.max(paid, 0);
}

export function remainingOf(payment: PaymentLike): number {
  if (typeof payment.remaining === "number") return Math.max(payment.remaining, 0);
  return Math.max(Number(payment.amount ?? 0) - paidAmountOf(payment), 0);
}

/** Qarz hisoblanmaydigan holatlar. */
export const NON_DEBT_STATUSES = ["paid", "exempt", "deferred"];

export function isDebtor(payment: PaymentLike): boolean {
  return !NON_DEBT_STATUSES.includes(payment.status ?? "") && remainingOf(payment) > 0;
}
