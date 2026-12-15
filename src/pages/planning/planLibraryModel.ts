// EA plan library: client and pure helpers (unit-tested). Grouping, dates and achievement come from the backend.
import { API } from './roadmapModel'

export const DOCUMENT_KINDS = ['PLAN', 'PROGRESS_REPORT', 'ANNUAL_REPORT', 'ASSESSMENT_REPORT', 'EVIDENCE', 'OTHER'] as const
export const ACTIVITY_STATUSES = ['PLANNED', 'IN_PROGRESS', 'DONE', 'DELAYED', 'CANCELLED'] as const

export interface PlanDocument {
  id: string; planId: string | null; relatedPlanIds: string[]; kind: string; title: string; titleAr?: string | null
  year: number; periodLabel?: string | null; version?: string | null; language?: string | null
  issuedAt?: string | null; approvedAt?: string | null; approvedBy?: string | null; preparedBy?: string | null
  achievementPct?: number | null; summary?: string | null; fileName: string; mimeType: string; size: number
  pageCount?: number | null; previewCount?: number; createdAt: string
}
export interface ScheduleItem { id?: string; name: string; start: string; end: string; status: string }
export interface LibraryPlan {
  id: string; nameEn: string; nameAr?: string | null; status: string; periodLabel?: string | null
  periodStart?: string | null; periodEnd?: string | null; issuedAt?: string | null; approvedAt?: string | null
  approvedBy?: string | null; preparedBy?: string | null; version?: string | null; owner?: string | null; progressPct?: number | null
  createdAt: string; planType?: { code?: string; nameEn?: string; nameAr?: string | null } | null
  year: number; years: number[]; documents: PlanDocument[]; planDocuments: number; reports: number
  reportedAchievementPct: number | null; reportedAt: string | null
  activityProgress: { total: number; done: number; inProgress: number; delayed: number; planned: number; cancelled: number }
  schedule: ScheduleItem[]
}
export interface LibraryYear { year: number; plans: LibraryPlan[]; documents: PlanDocument[] }
export interface Library { years: LibraryYear[]; totals: { plans: number; documents: number; reports: number; firstYear: number | null; lastYear: number | null } }

export function makePlanLibraryApi(base: string = API) {
  const token = () => localStorage.getItem('ea_token')
  const auth = () => ({ Authorization: `Bearer ${token()}` })
  const handle = async (r: Response) => {
    const text = await r.text()
    let body: any = null
    try { body = text ? JSON.parse(text) : null } catch { body = null }
    if (!r.ok) throw new Error(body?.message ? (Array.isArray(body.message) ? body.message.join(', ') : body.message) : `HTTP ${r.status}`)
    return body
  }
  const blob = async (path: string) => {
    const r = await fetch(`${base}${path}`, { headers: auth() })
    if (!r.ok) throw new Error(`HTTP ${r.status}`)
    return r.blob()
  }
  return {
    library: (): Promise<Library> => fetch(`${base}/ea-planning/library`, { headers: auth() }).then(handle),
    list: (planId: string): Promise<PlanDocument[]> => fetch(`${base}/ea-planning/documents?planId=${encodeURIComponent(planId)}`, { headers: auth() }).then(handle),
    upload: (form: FormData): Promise<PlanDocument> => fetch(`${base}/ea-planning/documents`, { method: 'POST', headers: auth(), body: form }).then(handle),
    update: (id: string, body: Record<string, unknown>): Promise<PlanDocument> => fetch(`${base}/ea-planning/documents/${id}`, { method: 'PATCH', headers: { ...auth(), 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).then(handle),
    remove: (id: string) => fetch(`${base}/ea-planning/documents/${id}`, { method: 'DELETE', headers: auth() }).then(handle),
    outline: (id: string): Promise<{ pages: Array<{ n: number; title: string; text: string }>; previewCount: number; pageCount: number | null }> => fetch(`${base}/ea-planning/documents/${id}/outline`, { headers: auth() }).then(handle),
    file: (id: string) => blob(`/ea-planning/documents/${id}/file`),
    page: (id: string, n: number) => blob(`/ea-planning/documents/${id}/pages/${n}`),
  }
}
export type PlanLibraryApi = ReturnType<typeof makePlanLibraryApi>

export function fill(text: string, vars: Record<string, string | number | null | undefined>) {
  return text.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '').toString())
}

/**
 * A document date written out ("15 December 2025" / "15 ديسمبر 2025", Latin digits), or '' when none.
 * Plan documents are often dated by month only; such dates are recorded as the 1st and shown as month and year.
 */
export function longDate(d: string | null | undefined, isAR: boolean): string {
  if (!d) return ''
  const x = new Date(d)
  if (Number.isNaN(x.getTime())) return ''
  const monthOnly = x.getUTCDate() === 1
  return new Intl.DateTimeFormat(isAR ? 'ar-u-ca-gregory-nu-latn' : 'en-GB', { ...(monthOnly ? {} : { day: 'numeric' as const }), month: 'long', year: 'numeric', timeZone: 'UTC' }).format(x)
}

/** The date a document is shown with: issued, else approved. */
export const docDate = (d: Pick<PlanDocument, 'issuedAt' | 'approvedAt'>) => d.issuedAt || d.approvedAt || null

export const planName = (p: Pick<LibraryPlan, 'nameEn' | 'nameAr'>, isAR: boolean) => (isAR ? p.nameAr || p.nameEn : p.nameEn || p.nameAr || '')
export const docTitle = (d: Pick<PlanDocument, 'title' | 'titleAr'>, isAR: boolean) => (isAR ? d.titleAr || d.title : d.title)

export function fileSize(bytes: number): string {
  if (!bytes) return ''
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

/** Plans and documents matching a search / kind, keeping only years with something left. */
export function filterLibrary(lib: Library, opts: { year?: number | null; kind?: string; search?: string }): LibraryYear[] {
  const q = (opts.search || '').trim().toLowerCase()
  const docOk = (d: PlanDocument) => (!opts.kind || d.kind === opts.kind) && (!q || [d.title, d.titleAr, d.fileName, d.periodLabel, d.summary].some(v => (v || '').toLowerCase().includes(q)))
  return lib.years
    .filter(y => !opts.year || y.year === opts.year)
    .map(y => ({
      ...y,
      plans: y.plans
        .map(p => {
          const planHit = !q || [p.nameEn, p.nameAr, p.periodLabel, p.planType?.nameEn, p.planType?.nameAr].some(v => (v || '').toLowerCase().includes(q))
          const docs = p.documents.filter(d => (!opts.kind || d.kind === opts.kind) && (planHit || docOk(d)))
          if (!planHit && !docs.length) return null
          if (opts.kind && !docs.length) return null
          return { ...p, documents: docs }
        })
        .filter((p): p is LibraryPlan => !!p),
      documents: y.documents.filter(docOk),
    }))
    .filter(y => y.plans.length || y.documents.length)
}

/** Months (YYYY-MM) a plan's timeline covers: its schedule, within its own years. */
export function timelineMonths(plan: Pick<LibraryPlan, 'schedule' | 'years'>): string[] {
  if (!plan.schedule.length) return []
  const starts = plan.schedule.map(s => s.start).sort()
  const ends = plan.schedule.map(s => s.end).sort()
  let [y, m] = starts[0].split('-').map(Number)
  const last = ends[ends.length - 1]
  const out: string[] = []
  while (out.length < 36) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    out.push(key)
    if (key >= last) break
    m++; if (m > 12) { m = 1; y++ }
  }
  return out
}

/** Short month label for the timeline header. */
export function monthLabel(month: string, isAR: boolean): string {
  const [y, m] = month.split('-').map(Number)
  return new Intl.DateTimeFormat(isAR ? 'ar-u-ca-gregory-nu-latn' : 'en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, 1)))
}

/** Grid column span (1-based) of an activity within the timeline months. */
export function spanOf(item: ScheduleItem, months: string[]): { from: number; to: number } | null {
  const from = months.indexOf(item.start)
  const to = months.indexOf(item.end)
  if (from < 0) return null
  return { from: from + 1, to: (to < 0 ? months.length : to + 1) + 1 }
}

/** Multipart body for an upload; empty fields are left out. */
export function uploadForm(file: File, fields: Record<string, unknown>): FormData {
  const form = new FormData()
  form.append('file', file)
  for (const [k, v] of Object.entries(fields)) {
    if (v === undefined || v === null || v === '') continue
    if (Array.isArray(v)) { if (v.length) form.append(k, JSON.stringify(v)); continue }
    form.append(k, String(v))
  }
  return form
}

/** Save a blob with a file name (used for downloads). */
export function saveBlob(blob: Blob, fileName: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}
