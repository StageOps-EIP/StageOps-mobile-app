/** Local calendar day of a timestamp, as 'YYYY-MM-DD' (the backend's day format). */
export function toLocalDay(epochMs: number): string {
  const d = new Date(epochMs);
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${month}-${day}`;
}
