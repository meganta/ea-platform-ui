import { API_BASE, getToken } from '../../lib/api'

export type DeliverableFormat = 'XLSX' | 'DOCX' | 'PPTX' | 'ZIP'
export type DeliverableOption = 'subject' | 'views' | 'architectures' | 'patterns' | 'policyOwners'
export interface Deliverable {
  code: string; number: number; title: [string, string]; summary: [string, string]; format: DeliverableFormat
  sources: string[]; options: DeliverableOption[]; records: number
}
export interface ViewChoice { id: string; name: string; state: { type: string; name: string; date?: string | null } | null }
export interface ArchitectureChoice { id: string; code: string; name: string; nameAr?: string | null; kind: string; domainCode?: string | null }
export interface DeliverablesCatalogue {
  deliverables: Deliverable[]
  options: { policyOwners: Array<{ owner: string; policies: number }>; views: ViewChoice[]; architectures: ArchitectureChoice[] }
}
export interface Choices { subjectId?: string; viewIds?: string[]; architectureIds?: string[]; policyOwners?: string[] }

const headers = () => ({ 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) })

async function fail(res: Response): Promise<never> {
  const body = await res.json().catch(() => ({}))
  throw new Error(Array.isArray(body?.message) ? body.message.join('; ') : body?.message || `HTTP ${res.status}`)
}

/** The file name the server gave (RFC 5987 filename*), else a fallback. */
export function fileNameOf(disposition: string | null, fallback: string): string {
  const m = /filename\*=UTF-8''([^;]+)/i.exec(disposition || '')
  if (m) { try { return decodeURIComponent(m[1]) } catch { /* fall through */ } }
  const plain = /filename="?([^";]+)"?/i.exec(disposition || '')
  return plain ? plain[1] : fallback
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export const deliverablesApi = {
  async catalogue(): Promise<DeliverablesCatalogue> {
    const res = await fetch(`${API_BASE}/ea-deliverables`, { headers: headers() })
    if (!res.ok) return fail(res)
    return res.json()
  },
  async searchObjects(q: string): Promise<Array<{ id: string; name: string; assetType: string }>> {
    const res = await fetch(`${API_BASE}/ea-repository/assets?search=${encodeURIComponent(q)}&pageSize=8&page=1`, { headers: headers() })
    if (!res.ok) return []
    const r = await res.json()
    return (Array.isArray(r) ? r : r?.items || r?.data || []).slice(0, 8)
  },
  /** Prepares one deliverable and saves it; returns the file name. */
  async download(code: string, language: 'EN' | 'AR', choices: Choices): Promise<string> {
    const res = await fetch(`${API_BASE}/ea-deliverables/${encodeURIComponent(code)}`, { method: 'POST', headers: headers(), body: JSON.stringify({ language, ...choices }) })
    if (!res.ok) return fail(res)
    const name = fileNameOf(res.headers.get('content-disposition'), `${code}`)
    save(await res.blob(), name)
    return name
  },
  async downloadAll(language: 'EN' | 'AR', byCode: Record<string, Choices>): Promise<string> {
    const res = await fetch(`${API_BASE}/ea-deliverables/bundle`, { method: 'POST', headers: headers(), body: JSON.stringify({ language, byCode }) })
    if (!res.ok) return fail(res)
    const name = fileNameOf(res.headers.get('content-disposition'), 'EA Deliverables.zip')
    save(await res.blob(), name)
    return name
  },
}

// ── Required EA outputs (DGA) ──────────────────────────────────────────────
export type OutputState = 'NOT_STARTED' | 'ASSESSING' | 'IN_PROGRESS' | 'COMPLETE_UNAPPROVED' | 'APPROVED'
export type SectionStatus = 'COVERED' | 'PARTIAL' | 'MISSING' | 'UNVERIFIED' | 'NOT_ASSESSED'
export interface Bilingual { ar: string; en: string }
export interface OutputSource extends Bilingual { route: string }
export interface Completeness { overall: number | null; content: number | null; structure: number | null; covered: number; total: number }
export interface OutputGap { key: string; kind: 'DOCUMENT' | 'SECTION' | 'STRUCTURE' | 'APPROVAL'; status?: SectionStatus; ar: string; en: string; closeAr: string; closeEn: string; route?: string }
export interface PortfolioOutput {
  code: string; no: number; kind?: OutputKind; annual?: boolean; ar: string; en: string; approval: string; approvalLabel: Bilingual; partialSource: boolean; sectionCount: number
  sources: OutputSource[]; versionCount: number; state: OutputState
  latest: { id: string; version: string; status: string; issuedAt: string | null; createdAt: string; fileName: string; assessmentStatus: string; completeness: Completeness | null } | null
  approvedVersion: { id: string; version: string; approvedAt: string | null; approvedBy: string | null } | null
  gaps: OutputGap[]
  plan?: PlanSummary | null
}
/** EA plan activities that prepare an output (from EA Planning, `dgaCodes`). */
export interface PlannedActivity { planId: string; planName: string; planNameAr: string | null; planStatus: string; activityId: string | null; name: string; owner: string | null; reviewer: string | null; start: string | null; end: string | null; status: string; overdue: boolean }
export interface PlanSummary { activities: number; open: number; done: number; overdue: number; due: string | null; owners: string[] }
export type OutputKind = 'DOCUMENT' | 'PLAN' | 'REPORT'
export interface Portfolio { outputs: PortfolioOutput[]; summary: { byKind?: Record<OutputKind, { total: number; approved: number; notStarted: number }>; total: number; approved: number; notStarted: number; inProgress: number; averageCompleteness: number | null; planned?: number; planOverdue?: number } }
export interface OutputSection extends Bilingual { key: string; source?: OutputSource }
export interface DecidedSection { key: string; status: SectionStatus; pages: number[]; quote: string | null; note: string | null; basis: 'TEXT_CHECK' | 'AI' | 'PERSON' }
export interface OutputVersion {
  id: string; outputCode: string; version: string; title: string | null; status: 'DRAFT' | 'APPROVED'; issuedAt: string | null; notes: string | null
  fileName: string; size: number; pageCount: number | null; approvedAt: string | null; approvedBy: string | null; approvalNote: string | null
  approvalFileName: string | null; hasApprovalFile: boolean; assessmentStatus: 'PENDING' | 'RUNNING' | 'DONE' | 'FAILED'; assessmentError: string | null
  assessedAt: string | null; sections: DecidedSection[] | null; limitations: string[]; completeness: Completeness | null; createdAt: string
}
export interface OutputDetail {
  output: { code: string; no: number; ar: string; en: string; approval: string; approvalLabel: Bilingual; partialSource?: boolean; sections: OutputSection[]; sources: OutputSource[] }
  versions: OutputVersion[]
  gaps: OutputGap[]
  plan?: PlannedActivity[]
}

/** An API error with the server's code (e.g. MINUTES_DO_NOT_NAME_DOCUMENT). */
export type SeamAxisCode = 'AXIS_1' | 'AXIS_2' | 'AXIS_3' | 'AXIS_4'
export interface SeamLevel extends Bilingual { level: number; from: number; to: number; durationAr: string; durationEn: string; outcome: 'REPORT' | 'CERTIFICATE' }
export interface SeamCheck extends Bilingual { key: string; axis: SeamAxisCode; route: string; unit: 'COUNT' | 'PCT'; target: number; closeAr: string; closeEn: string; value: number | null; ratio: number | null }
export interface SeamGap extends Bilingual { kind: 'OUTPUT_MISSING' | 'OUTPUT_INCOMPLETE' | 'OUTPUT_UNAPPROVED' | 'TOOL_BELOW_TARGET'; code: string; completeness?: number | null; value?: number | null; target?: number; unit?: 'COUNT' | 'PCT'; route?: string; closeAr?: string; closeEn?: string }
export interface SeamAxis extends Bilingual {
  code: SeamAxisCode; no: number; descAr: string; descEn: string
  documents: { score: number | null; total: number; uploaded: number; approved: number; outputs: Array<{ code: string; completeness: number | null; approved: boolean; exists: boolean }> }
  tool: { score: number | null; checks: SeamCheck[]; measured: number }
  achievement: number | null
  gaps: SeamGap[]
}
export interface SeamDashboard { generatedAt: string; levels: SeamLevel[]; axes: SeamAxis[]; summary: { overall: number | null; weakest: SeamAxisCode | null }; axisCount: number }

export class ApiError extends Error { constructor(message: string, readonly code?: string) { super(message) } }

const authOnly = () => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) as Record<string, string>
async function failCoded(res: Response): Promise<never> {
  const body = await res.json().catch(() => ({}))
  const m = body?.message
  const message = typeof m === 'object' && m ? m.message : Array.isArray(m) ? m.join('; ') : m
  throw new ApiError(message || `HTTP ${res.status}`, body?.code || (typeof m === 'object' ? m?.code : undefined))
}
async function json<T>(res: Response): Promise<T> { if (!res.ok) return failCoded(res); return res.json() }
async function saveFrom(res: Response, fallback: string): Promise<string> {
  if (!res.ok) return failCoded(res)
  const name = fileNameOf(res.headers.get('content-disposition'), fallback)
  save(await res.blob(), name)
  return name
}
const O = () => `${API_BASE}/ea-deliverables/outputs`

export const outputsApi = {
  portfolio: async (): Promise<Portfolio> => json(await fetch(O(), { headers: headers() })),
  seam: async (): Promise<SeamDashboard> => json(await fetch(`${O()}/seam`, { headers: headers() })),
  detail: async (code: string): Promise<OutputDetail> => json(await fetch(`${O()}/${encodeURIComponent(code)}`, { headers: headers() })),
  upload: async (code: string, file: File, fields: { version: string; issuedAt?: string; notes?: string }): Promise<OutputVersion> => {
    const form = new FormData()
    form.append('file', file)
    Object.entries(fields).forEach(([k, v]) => { if (v) form.append(k, v) })
    return json(await fetch(`${O()}/${encodeURIComponent(code)}/versions`, { method: 'POST', headers: authOnly(), body: form }))
  },
  approve: async (id: string, file: File, fields: { approvedAt?: string; approvedBy?: string; note?: string; confirmNamed?: boolean }): Promise<OutputVersion> => {
    const form = new FormData()
    form.append('file', file)
    Object.entries(fields).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== false) form.append(k, String(v)) })
    return json(await fetch(`${O()}/versions/${id}/approval`, { method: 'POST', headers: authOnly(), body: form }))
  },
  revokeApproval: async (id: string): Promise<OutputVersion> => json(await fetch(`${O()}/versions/${id}/approval`, { method: 'DELETE', headers: headers() })),
  reassess: async (id: string): Promise<OutputVersion> => json(await fetch(`${O()}/versions/${id}/assess`, { method: 'POST', headers: headers() })),
  setSection: async (id: string, key: string, status: string, note?: string): Promise<OutputVersion> =>
    json(await fetch(`${O()}/versions/${id}/sections/${encodeURIComponent(key)}`, { method: 'PUT', headers: headers(), body: JSON.stringify({ status, note }) })),
  remove: async (id: string) => json(await fetch(`${O()}/versions/${id}`, { method: 'DELETE', headers: headers() })),
  downloadVersion: async (id: string, fallback: string) => saveFrom(await fetch(`${O()}/versions/${id}/file`, { headers: headers() }), fallback),
  downloadMinutes: async (id: string) => saveFrom(await fetch(`${O()}/versions/${id}/approval/file`, { headers: headers() }), 'minutes'),
  downloadRegister: async (language: 'AR' | 'EN') => saveFrom(await fetch(`${O()}/register.xlsx?language=${language}`, { headers: headers() }), 'EA outputs register.xlsx'),
}
