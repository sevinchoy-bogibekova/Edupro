/**
 * Submit payloadidan bo'sh string, null, undefined, NaN qiymatlarni olib tashlaydi.
 * Server zod schema faqat haqiqiy qiymatlarni qabul qiladi.
 */
export function cleanPayload(obj: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(obj).filter(([, v]) => {
      if (v === "" || v === null || v === undefined) return false;
      if (typeof v === "number" && isNaN(v)) return false;
      return true;
    })
  );
}
