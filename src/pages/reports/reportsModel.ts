// Pure statistics for the Reports pages: every figure shown is counted here
// from the rows the owning module returned (nothing is estimated).

export type Bucket = { month: string; parts: Record<string, number>; total: number }
export type Count = { key: string; n: number; value: number }

export const monthOf = (d?: string | Date | null): string | null => {
  if (!d) return null
  const s = typeof d === 'string' ? d : d.toISOString()
  return /^\d{4}-\d{2}/.test(s) ? s.slice(0, 7) : null
}

/** Consecutive months from the earliest to the latest given month, at most `max` (the latest kept). */
export function monthRange(months: (string | null)[], max = 24): string[] {
  const ms = months.filter((m): m is string => !!m).sort()
  if (!ms.length) return []
  const [fy, fm] = ms[0].split('-').map(Number)
  const [ly, lm] = ms[ms.length - 1].split('-').map(Number)
  const out: string[] = []
  for (let y = fy, m = fm; y < ly || (y === ly && m <= lm); m === 12 ? (y++, m = 1) : m++) out.push(`${y}-${String(m).padStart(2, '0')}`)
  return out.slice(-max)
}

/** Rows per month split by a key; `weight` sums a value instead of counting. Months with no rows are kept (zero). */
export function monthly<R>(rows: R[], dateOf: (r: R) => string | null | undefined, keyOf: (r: R) => string, opts: { max?: number; weight?: (r: R) => number; months?: string[] } = {}): Bucket[] {
  const months = opts.months || monthRange(rows.map(r => monthOf(dateOf(r))), opts.max)
  const map = new Map(months.map(m => [m, { month: m, parts: {} as Record<string, number>, total: 0 }]))
  for (const r of rows) {
    const b = map.get(monthOf(dateOf(r)) || '')
    if (!b) continue
    const w = opts.weight ? opts.weight(r) || 0 : 1
    const k = keyOf(r)
    b.parts[k] = (b.parts[k] || 0) + w
    b.total += w
  }
  return months.map(m => map.get(m)!)
}

/** The twelve months of a year. */
export const yearMonths = (year: string) => Array.from({ length: 12 }, (_, i) => `${year}-${String(i + 1).padStart(2, '0')}`)

/** Rows grouped by key, largest first; `weight` sums a value alongside the count. */
export function countBy<R>(rows: R[], keyOf: (r: R) => string | null | undefined, weight?: (r: R) => number): Count[] {
  const m = new Map<string, Count>()
  for (const r of rows) {
    const k = keyOf(r)
    if (!k) continue
    const c = m.get(k) || { key: k, n: 0, value: 0 }
    c.n++
    c.value += weight ? weight(r) || 0 : 0
    m.set(k, c)
  }
  return [...m.values()].sort((a, b) => (weight ? b.value - a.value : 0) || b.n - a.n || a.key.localeCompare(b.key))
}

/** Whole-number percentage, or null when there is nothing to divide by. */
export const pct = (n: number, d: number): number | null => (d > 0 ? Math.round((n / d) * 100) : null)

const DAY = 86400000
/** Average whole days between two dates over the rows that have both, or null. */
export function avgDays<R>(rows: R[], from: (r: R) => string | null | undefined, to: (r: R) => string | null | undefined): number | null {
  const ds = rows.map(r => { const a = from(r), b = to(r); return a && b ? (Date.parse(b) - Date.parse(a)) / DAY : NaN }).filter(d => Number.isFinite(d) && d >= 0)
  return ds.length ? Math.round((ds.reduce((s, d) => s + d, 0) / ds.length) * 10) / 10 : null
}

/** Completed rows finished on or before their due date, over completed rows that had one. */
export function onTime<R>(rows: R[], done: (r: R) => string | null | undefined, due: (r: R) => string | null | undefined): { n: number; of: number; pct: number | null } {
  const withDue = rows.filter(r => done(r) && due(r))
  const n = withDue.filter(r => Date.parse(done(r)!) <= Date.parse(due(r)!) + DAY - 1).length
  return { n, of: withDue.length, pct: pct(n, withDue.length) }
}

/** The latest rows by date (newest first). */
export function latest<R>(rows: R[], dateOf: (r: R) => string | null | undefined, n = 8): R[] {
  return rows.filter(r => dateOf(r)).sort((a, b) => String(dateOf(b)).localeCompare(String(dateOf(a)))).slice(0, n)
}

/** The busiest month (most rows or largest value), or null. */
export const peak = (b: Bucket[]): Bucket | null => b.reduce<Bucket | null>((p, c) => (c.total > 0 && (!p || c.total > p.total) ? c : p), null)

/** Short month label with Latin digits, e.g. "Jul 25" / "يوليو 25". */
const EN_M = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const AR_M = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر']
export function monthLabel(month: string, isAR: boolean, withYear = true): string {
  const [y, m] = month.split('-')
  const name = (isAR ? AR_M : EN_M)[Number(m) - 1] || m
  return withYear ? `${name} ${y.slice(2)}` : name
}

/** Compact amount with Latin digits: 1.2M, 350K. */
export function compact(n: number | null | undefined): string {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—'
  const a = Math.abs(n)
  if (a >= 1e9) return `${+(n / 1e9).toFixed(1)}B`
  if (a >= 1e6) return `${+(n / 1e6).toFixed(1)}M`
  if (a >= 1e3) return `${+(n / 1e3).toFixed(1)}K`
  return String(Math.round(n))
}
