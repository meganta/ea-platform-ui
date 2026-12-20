// A report page as a PowerPoint: an outline built from the figures the page
// already shows (counted in reportsModel, never estimated). The backend renders
// it in the organization's template and style (POST /branding/decks/render).

import { Bucket, monthLabel } from './reportsModel'

export type DeckFigure = { label: string; value: string | number | null | undefined; note?: string }
export type DeckChart = { title: string; valueTitle: string; items: { label: string; value: number }[]; percent?: boolean }
export type DeckTable = { title: string; columns: string[]; rows: (string | number | null | undefined)[][] }
export type ReportDeckInput = {
  title: string
  isAR: boolean
  /** The filters in force, worded as on screen; shown as the subtitle. */
  subtitle?: string
  figuresTitle: string
  figures: DeckFigure[]
  charts: DeckChart[]
  table?: DeckTable
}

// The backend's limits (copilot-deck.ts DECK_LIMITS / CHART_LIMITS).
export const DECK = { fields: 10, chartMin: 2, chartMax: 12, label: 40, columns: 6, rows: 15, cell: 200, title: 160 }

const cut = (v: unknown, n: number) => { const s = v === null || v === undefined ? '' : String(v).trim(); return s.length > n ? s.slice(0, n - 1) + '…' : s }

/** A chart slide, or nothing when fewer than two values (or only zeros) are left. */
export function chartSlide(c: DeckChart) {
  const items = c.items.filter(i => cut(i.label, DECK.label) && Number.isFinite(i.value)).slice(0, DECK.chartMax)
  if (items.length < DECK.chartMin || !items.some(i => i.value !== 0)) return null
  return { kind: 'CHART', title: cut(c.title, DECK.title), chart: { valueTitle: cut(c.valueTitle, 60), categories: items.map(i => cut(i.label, DECK.label)), values: items.map(i => i.value), percent: !!c.percent } }
}

/** The latest months of a monthly breakdown (one series: the month's total). */
export function monthItems(buckets: Bucket[], isAR: boolean, max = DECK.chartMax) {
  return buckets.slice(-max).map(b => ({ label: monthLabel(b.month, isAR), value: Math.round(b.total * 100) / 100 }))
}

export function reportOutline(input: ReportDeckInput) {
  const slides: any[] = []
  const fields = input.figures
    .filter(f => f.value !== null && f.value !== undefined && String(f.value) !== '')
    .slice(0, DECK.fields)
    .map(f => ({ label: cut(f.label, 80), value: cut(f.note ? `${f.value} (${f.note})` : f.value, 400) }))
  if (fields.length) slides.push({ kind: 'FIELDS', title: cut(input.figuresTitle, DECK.title), fields })
  for (const c of input.charts) { const s = chartSlide(c); if (s) slides.push(s) }
  if (input.table && input.table.rows.length) {
    const columns = input.table.columns.slice(0, DECK.columns).map(c => cut(c, 60))
    slides.push({ kind: 'TABLE', title: cut(input.table.title, DECK.title), table: { columns, rows: input.table.rows.slice(0, DECK.rows).map(r => columns.map((_, i) => cut(r[i], DECK.cell))) } })
  }
  return { title: cut(input.title, DECK.title), ...(input.subtitle ? { subtitle: cut(input.subtitle, DECK.title) } : {}), language: input.isAR ? 'AR' : 'EN', slides }
}

/** File name: the report title and the year or date. */
export const deckFileName = (title: string, suffix: string) => `${title} ${suffix}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()
