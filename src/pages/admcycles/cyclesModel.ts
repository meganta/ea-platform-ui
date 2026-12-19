// Pure calculations behind the ADM cycles list, module dashboard and cycle charts (no React, unit-tested).
import { CycleSummary, Content, DOMAINS, DomainMaturity, GAP_CATEGORIES } from './admCyclesApi'

export const yearOf = (iso: string | null | undefined) => (iso ? Number(iso.slice(0, 4)) : null)
/** The period a cycle covers: its facts, else creation (and completion). */
export function periodOf(c: CycleSummary): { start: string; end: string | null } {
  return { start: c.facts?.start || c.createdAt.slice(0, 10), end: c.facts?.end || (c.completedAt ? c.completedAt.slice(0, 10) : null) }
}
/** Years a cycle touches (start to end; an open cycle runs to its start year at least). */
export function yearsOf(c: CycleSummary): number[] {
  const p = periodOf(c)
  const a = yearOf(p.start) as number
  const b = yearOf(p.end) ?? a
  const out: number[] = []
  for (let y = Math.min(a, b); y <= Math.max(a, b); y++) out.push(y)
  return out
}
export interface CycleFilter { q: string; year: string; status: string }
export function filterCycles(list: CycleSummary[], f: CycleFilter): CycleSummary[] {
  const q = f.q.trim().toLowerCase()
  return list.filter(c =>
    (!q || [c.name, c.code, c.eaGoal, c.dtGoal, c.strategicGoal].some(x => (x || '').toLowerCase().includes(q))) &&
    (!f.year || yearsOf(c).includes(Number(f.year))) &&
    (!f.status || c.status === f.status))
}
export const allYears = (list: CycleSummary[]) => [...new Set(list.flatMap(yearsOf))].sort((a, b) => b - a)
/** Oldest first, by the period start. */
export const chronological = (list: CycleSummary[]) => [...list].sort((a, b) => periodOf(a).start.localeCompare(periodOf(b).start) || a.code.localeCompare(b.code))

export interface Bar { id: string; startPct: number; widthPct: number; open: boolean }
/** Places each cycle on a year axis (whole years from the first start to the last end, today for open cycles). */
export function timelineLayout(list: CycleSummary[], today = new Date().toISOString().slice(0, 10)) {
  if (!list.length) return { years: [] as number[], bars: [] as Bar[], todayPct: null as number | null }
  const ps = list.map(c => ({ c, ...periodOf(c) }))
  const first = Math.min(...ps.map(p => yearOf(p.start) as number))
  const last = Math.max(...ps.map(p => yearOf(p.end || today) as number))
  const t0 = Date.UTC(first, 0, 1)
  const t1 = Date.UTC(last + 1, 0, 1)
  const pct = (iso: string) => Math.min(100, Math.max(0, ((Date.parse(iso) - t0) / (t1 - t0)) * 100))
  const years: number[] = []
  for (let y = first; y <= last; y++) years.push(y)
  const bars = ps.map(p => {
    const s = pct(p.start)
    const e = pct(p.end || today)
    return { id: p.c.id, startPct: s, widthPct: Math.max(1.2, e - s), open: !p.end }
  })
  const tp = pct(today)
  return { years, bars, todayPct: tp > 0 && tp < 100 ? tp : null }
}

export function moduleTotals(list: CycleSummary[]) {
  const sum = (f: (c: CycleSummary) => number) => list.reduce((a, c) => a + f(c), 0)
  return {
    cycles: list.length,
    completed: list.filter(c => c.status === 'COMPLETED').length,
    running: list.filter(c => c.status === 'IN_PROGRESS' || c.status === 'CHARTER_APPROVED').length,
    initiatives: sum(c => c.facts?.initiatives.total || 0),
    approved: sum(c => c.facts?.initiatives.approved || 0),
    gaps: sum(c => c.facts?.gaps.total || 0),
    issued: sum(c => c.facts?.deliverables.issued || 0),
    needed: sum(c => c.facts?.deliverables.needed || 0),
    gapsByCategory: Object.fromEntries(GAP_CATEGORIES.map(k => [k, sum(c => c.facts?.gaps.byCategory[k] || 0)])) as Record<string, number>,
  }
}

/** Domains x cycles (oldest first): each cell the domain's average maturity now and targeted in that cycle. */
export function maturityMatrix(list: CycleSummary[]) {
  const cycles = chronological(list)
  const domains = DOMAINS.filter(d => cycles.some(c => c.facts?.maturity.some(m => m.domain === d && m.current !== null)))
  const cell = (c: CycleSummary, d: string) => c.facts?.maturity.find(m => m.domain === d && (m.current !== null || m.target !== null)) || null
  return { cycles, domains, cell }
}

/** Each domain's average maturity from a cycle's own content (the same rule as the backend facts). */
export function domainMaturity(content: Content, domains: string[]): DomainMaturity[] {
  const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null)
  return domains.map(domain => {
    const comps = (content.domains as any)?.[domain]?.components || []
    const cur = comps.map((c: any) => c.maturity).filter((x: any) => typeof x === 'number')
    const tgt = comps.map((c: any) => c.target).filter((x: any) => typeof x === 'number')
    return { domain, components: comps.length, assessed: cur.length, current: avg(cur), target: avg(tgt) }
  })
}

/** Gaps counted by domain x closure category. */
export function gapMatrix(gaps: Array<Record<string, string>>, domains: string[]) {
  const rows = [...new Set([...domains, ...gaps.map(g => g.domain).filter(Boolean)])]
  const count = (d: string, c: string) => gaps.filter(g => g.domain === d && g.category === c).length
  const max = Math.max(0, ...rows.flatMap(d => GAP_CATEGORIES.map(c => count(d, c))))
  return { rows, cols: [...GAP_CATEGORIES], count, max }
}

/** 0..1 strength of a heatmap cell (for its background). */
export const shade = (v: number | null, max: number) => (v === null || max <= 0 ? 0 : Math.max(0.08, Math.min(1, v / max)))

/** Maturity as "now -> target" (just "now" when no target is recorded). */
export const matText = (cur: number | null, tgt: number | null) => (cur === null && tgt === null ? '—' : tgt === null ? String(cur) : `${cur ?? '—'} → ${tgt}`)
