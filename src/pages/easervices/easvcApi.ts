import { API_BASE, getToken } from '../../lib/api'

export type Performer = 'REQUESTER' | 'EA_TEAM' | 'APPROVER'
export type StatusCategory = 'OPEN' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CLOSED'
export type InputType = 'TEXT' | 'LONG_TEXT' | 'NUMBER' | 'DATE' | 'FILE'
export type ServiceType = 'INTERNAL' | 'EXTERNAL' | 'BOTH'
export type Priority = 'LOW' | 'MEDIUM' | 'HIGH'
export type WorkflowSource = 'DOCUMENT' | 'DEFAULT' | 'CUSTOM' | 'PROCESS'
export type SyncStatus = 'NOT_SYNCED' | 'SYNCED' | 'FAILED' | 'NOT_CONFIGURED'

export const PERFORMERS: Performer[] = ['REQUESTER', 'EA_TEAM', 'APPROVER']
export const CATEGORIES: StatusCategory[] = ['OPEN', 'IN_PROGRESS', 'REVIEW', 'DONE']
export const ALL_CATEGORIES: StatusCategory[] = ['OPEN', 'IN_PROGRESS', 'REVIEW', 'DONE', 'CLOSED']
export const INPUT_TYPES: InputType[] = ['TEXT', 'LONG_TEXT', 'NUMBER', 'DATE', 'FILE']
export const SERVICE_TYPES: ServiceType[] = ['INTERNAL', 'EXTERNAL', 'BOTH']
export const PRIORITIES: Priority[] = ['LOW', 'MEDIUM', 'HIGH']
export const SOURCES: WorkflowSource[] = ['DOCUMENT', 'DEFAULT', 'CUSTOM', 'PROCESS']
export const SYNC_STATUSES: SyncStatus[] = ['NOT_SYNCED', 'SYNCED', 'FAILED', 'NOT_CONFIGURED']

/** The documented procedure a status or step belongs to (services run by procedures). */
export interface ProcessRef { code: string; nameAr: string; nameEn: string }
export interface WorkflowStatus {
  code: string; nameAr: string; nameEn: string; category: StatusCategory
  process?: ProcessRef; roleAr?: string; roleEn?: string; days?: number; systems?: string[]
}
export interface WorkflowInput { key: string; labelAr: string; labelEn: string; type: InputType; required: boolean }
export interface WorkflowTransition { code: string; nameAr: string; nameEn: string; from: string[]; to: string; performer: Performer; inputs: WorkflowInput[]; commentRequired?: boolean; process?: ProcessRef }
export interface ServiceWorkflow { statuses: WorkflowStatus[]; transitions: WorkflowTransition[] }

/** The service card of the EA service guide (Arabic, as written in the guide). */
export interface ServiceCard {
  description?: string; responsibility?: string
  goals?: string[]; beneficiaries?: string[]; inputs?: string[]; outputs?: string[]; missions?: string[]; procedures?: string[]
  frequency?: string[]; duration?: string[]; channel?: string[]
}
export const CARD_LISTS = ['goals', 'beneficiaries', 'inputs', 'outputs', 'missions', 'procedures', 'frequency', 'duration', 'channel'] as const

export interface Rights { request: boolean; view: boolean; process: boolean; approve: boolean; manage: boolean }
export interface Person { name: string; nameAr: string | null; email: string }

export interface EaService {
  id: string; code: string; nameAr: string; nameEn: string; descriptionAr: string | null; descriptionEn: string | null
  serviceType: ServiceType; ownerUnit: string | null; slaDays: number | null; effectiveSlaDays: number | null; active: boolean
  workflow: ServiceWorkflow; workflowSource: WorkflowSource; workflowVersion: number; sortOrder: number
  openingInputs: WorkflowInput[]; requestCount: number; details: ServiceCard | null
  /** The documented procedures the service runs (empty for a guide or hand-made flow). */
  processes?: ProcessRef[]
}

export interface RequestRow {
  id: string; number: string; title: string; priority: Priority; status: string; statusCategory: StatusCategory
  statusNameAr: string; statusNameEn: string; service: { id: string; code: string; nameAr: string; nameEn: string } | null
  requester: Person | null; onBehalfOf: OnBehalfOf | null; assignee: Person | null; dueAt: string | null; overdue: boolean
  createdAt: string; completedAt: string | null; syncStatus: SyncStatus; externalKey: string | null; externalUrl: string | null
}
export interface OnBehalfOf { name: string; organization: string; email: string; phone: string }
export interface Action { code: string; nameAr: string; nameEn: string; to: string; performer: Performer | 'PLATFORM'; inputs: WorkflowInput[]; commentRequired: boolean; platform: boolean }
export interface PathStep {
  code: string; nameAr: string; nameEn: string; category: StatusCategory; state: 'PASSED' | 'CURRENT' | 'AHEAD' | 'SKIPPED'
  process?: ProcessRef; roleAr?: string; roleEn?: string; days?: number
}

/** One documented procedure of the EA department (GET /ea-services/procedures). */
export interface ProcedureStep {
  key: string; kind: 'TASK' | 'DECISION' | 'CALL'; nameAr: string; nameEn: string; roleAr: string | null; roleEn: string | null
  days: number | null; systems: string[]; call: string | null; next: string | null; options: Array<{ labelAr: string; labelEn: string; next: string }>
}
export interface Procedure {
  code: string; documentedCode: string | null; nameAr: string; nameEn: string; trigger: 'REQUEST' | 'PERIODIC'; endAr: string; endEn: string
  usualDays: number | null; services: string[]; calledBy: string[]
  repositoryAsset: { id: string; name: string; assetCode: string | null } | null; steps: ProcedureStep[]
}
export interface ProcedurePreview {
  id: string; code: string; nameAr: string; nameEn: string
  current: { source: WorkflowSource; version: number; statuses: number; steps: number; slaDays: number | null; processes: ProcessRef[] }
  proposed: { statuses: number; steps: number; slaDays: number | null; processes: ProcessRef[] }
  runningRequests: number; jiraMappingsUnmatched: number
}
/** Someone named on a recorded past step (they may have no ArchMind account). */
export interface StepPerson { name: string; email?: string; roleAr?: string; roleEn?: string }
export interface HistoryItem {
  id: string; kind: 'CREATED' | 'TRANSITION' | 'COMMENT' | 'ASSIGNED' | 'FEEDBACK' | 'SYNC' | 'IMPORTED' | 'RECORDED'; transitionCode: string | null
  transition: { nameAr: string; nameEn: string } | null; fromStatus: string | null; toStatus: string | null
  toStatusNameAr: string | null; toStatusNameEn: string | null; comment: string | null; values: any; actor: Person | null; createdAt: string
  /** A step recorded from before ArchMind ran the request: who did it and who took part. */
  recorded?: boolean; performedBy?: StepPerson | null; participants?: StepPerson[]
}
export interface RequestFile { id: string; inputKey: string | null; eventId: string | null; fileName: string; mimeType: string | null; size: number; uploadedBy: Person | null; createdAt: string }
export interface RequestDetail extends Omit<RequestRow, 'service' | 'syncStatus' | 'externalKey' | 'externalUrl'> {
  description: string | null; service: { id: string; code: string; nameAr: string; nameEn: string; serviceType: ServiceType; workflowVersion: number } | null
  workflowVersion: number; workflowOutdated: boolean; requesterUserId: string; assigneeUserId: string | null
  values: Record<string, string | number>; closedAt: string | null; satisfaction: number | null; feedback: string | null
  /** ADM cycles that record this request (the cycle owns the link). */
  admCycles?: Array<{ id: string; code: string; name: string; status: string; requirements?: Array<{ requirement: string; status: string }> }>
  sync: { status: SyncStatus; system: string | null; key: string | null; url: string | null; error: string | null; lastSyncedAt: string | null }
  path: PathStep[]; inputs: Array<WorkflowInput & { stepCode: string }>; actions: Action[]
  canComment: boolean; canAssign: boolean; canRate: boolean; canSync: boolean
  history: HistoryItem[]; files: RequestFile[]
}
export interface Figures {
  total: number; open: number; overdue: number; completed: number; closed: number
  onTime: { met: number; of: number }; avgDaysToComplete: number | null; satisfaction: { average: number | null; responses: number }
}
export interface Summary { totals: Figures; byService: Array<Figures & { serviceId: string; code: string; nameAr: string; nameEn: string }> }
export interface JiraSync { enabled: boolean; projectKey: string; issueType: string; statusMap: Record<string, string>; labels: string[] }
export interface Settings { defaultSlaDays: number | null; jiraSync: JiraSync }
export interface SyncInfo { provider: { system: string; configured: boolean; reason: string | null; baseUrl: string | null }; settings: JiraSync; requests: Record<string, number> }

/** Change footprint: what a request's change reached across ArchMind (GET requests/:id/footprint). */
export type FootprintStepKey = 'OBJECTS' | 'BASELINE_VIEW' | 'ASSESSMENT' | 'HEALTH' | 'PLAN' | 'REFERENCE' | 'ADM_CYCLE' | 'AFTER_VIEW' | 'SAVINGS' | 'CLOSED'
export type FootprintStatus = 'DONE' | 'PARTIAL' | 'MISSING' | 'WAITING' | 'NOT_APPLICABLE'
export type LinkKind = 'REPOSITORY_OBJECT' | 'EA_VIEW' | 'DESIGN_REVIEW' | 'FINANCIAL_OPPORTUNITY' | 'WORK_PACKAGE'
export const FOOTPRINT_STEPS: FootprintStepKey[] = ['OBJECTS', 'BASELINE_VIEW', 'ASSESSMENT', 'HEALTH', 'PLAN', 'REFERENCE', 'ADM_CYCLE', 'AFTER_VIEW', 'SAVINGS', 'CLOSED']
export const FOOTPRINT_STATUSES: FootprintStatus[] = ['DONE', 'PARTIAL', 'MISSING', 'WAITING', 'NOT_APPLICABLE']
export interface FootprintItem { id: string; name: string; status?: string | null; detail?: string | null; linkId?: string; role?: string; hidden?: boolean }
export interface FootprintStepResult { key: FootprintStepKey; status: FootprintStatus; done: number; total: number; items: FootprintItem[]; notApplicable: { reason: string; by: string; at: string } | null; ended?: boolean }
export interface Footprint { requestId: string; number: string; canEdit: boolean; see: Record<LinkKind, boolean>; steps: FootprintStepKey[]; results: FootprintStepResult[]; applicable: number; complete: number; finished: boolean; domains: string[] }
export interface LinkCandidate { id: string; name: string; detail: string | null; status: string | null }

/** An error from the API, with the list of problems the server found (workflow checks, missing inputs). */
export class ApiError extends Error {
  constructor(message: string, readonly problems: string[] = []) { super(message) }
}

const auth = (): Record<string, string> => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})

async function fail(res: Response): Promise<never> {
  const body = await res.json().catch(() => ({}))
  const m = body?.message
  if (m && typeof m === 'object' && !Array.isArray(m)) throw new ApiError(m.message || `HTTP ${res.status}`, Array.isArray(m.problems) ? m.problems : [])
  if (Array.isArray(body?.problems)) throw new ApiError(typeof m === 'string' ? m : `HTTP ${res.status}`, body.problems)
  throw new ApiError(Array.isArray(m) ? m.join('; ') : m || `HTTP ${res.status}`)
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...auth(), ...(init.headers || {}) } })
  if (!res.ok) return fail(res)
  return res.json()
}

const qs = (q: Record<string, string | undefined>) => {
  const p = Object.entries(q).filter(([, v]) => v !== undefined && v !== '') as Array<[string, string]>
  return p.length ? `?${new URLSearchParams(p).toString()}` : ''
}

/** Files are sent under the input key they answer. */
function form(fields: Record<string, string | undefined>, files: Array<{ key: string; file: File }>) {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) if (v !== undefined) fd.append(k, v)
  for (const f of files) fd.append(f.key, f.file)
  return fd
}

export function fileNameOf(disposition: string | null, fallback: string): string {
  const m = /filename\*=UTF-8''([^;]+)/i.exec(disposition || '')
  if (m) { try { return decodeURIComponent(m[1]) } catch { /* fall through */ } }
  return fallback
}

const S = '/ea-services'
export const easvcApi = {
  me: () => call<Rights>(`${S}/me`),
  catalogue: (includeInactive = false) => call<EaService[]>(`${S}/catalogue${includeInactive ? '?includeInactive=true' : ''}`),
  createService: (body: Partial<EaService> & { code: string }) => call<EaService>(`${S}/catalogue`, { method: 'POST', body: JSON.stringify(body) }),
  updateService: (id: string, body: Partial<EaService>) => call<EaService>(`${S}/catalogue/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) }),
  deleteService: (id: string) => call<{ deleted: boolean }>(`${S}/catalogue/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addDefaults: () => call<{ added: string[] }>(`${S}/catalogue/defaults`, { method: 'POST' }),
  procedures: () => call<Procedure[]>(`${S}/procedures`),
  previewProcedures: () => call<ProcedurePreview[]>(`${S}/catalogue/procedures/preview`),
  applyProcedures: (serviceCodes: string[], source: 'PROCESS' | 'GUIDE') =>
    call<{ applied: Array<{ code: string; source: WorkflowSource; version: number; statuses: number; steps: number; slaDays: number | null }> }>(`${S}/catalogue/procedures/apply`, { method: 'POST', body: JSON.stringify({ serviceCodes, source }) }),
  requests: (q: Record<string, string | undefined>) => call<{ scope: 'mine' | 'all'; requests: RequestRow[] }>(`${S}/requests${qs(q)}`),
  request: (id: string) => call<RequestDetail>(`${S}/requests/${encodeURIComponent(id)}`),
  create: (fields: { serviceId: string; title: string; description?: string; priority?: Priority; values?: Record<string, string>; onBehalfOf?: OnBehalfOf | null }, files: Array<{ key: string; file: File }>) =>
    call<RequestDetail>(`${S}/requests`, {
      method: 'POST',
      body: form({
        serviceId: fields.serviceId, title: fields.title, description: fields.description || undefined, priority: fields.priority,
        values: JSON.stringify(fields.values || {}), onBehalfOf: fields.onBehalfOf ? JSON.stringify(fields.onBehalfOf) : undefined,
      }, files),
    }),
  step: (id: string, transition: string, comment: string, values: Record<string, string>, files: Array<{ key: string; file: File }>) =>
    call<RequestDetail>(`${S}/requests/${encodeURIComponent(id)}/steps`, { method: 'POST', body: form({ transition, comment: comment || undefined, values: JSON.stringify(values) }, files) }),
  comment: (id: string, comment: string) => call<RequestDetail>(`${S}/requests/${encodeURIComponent(id)}/comments`, { method: 'POST', body: JSON.stringify({ comment }) }),
  assign: (id: string, assigneeUserId: string | null) => call<RequestDetail>(`${S}/requests/${encodeURIComponent(id)}/assignee`, { method: 'PUT', body: JSON.stringify({ assigneeUserId }) }),
  rate: (id: string, rating: number, feedback: string) => call<RequestDetail>(`${S}/requests/${encodeURIComponent(id)}/rating`, { method: 'POST', body: JSON.stringify({ rating, feedback: feedback || undefined }) }),
  sync: (id: string) => call<RequestDetail>(`${S}/requests/${encodeURIComponent(id)}/sync`, { method: 'POST' }),
  footprint: (id: string) => call<Footprint>(`${S}/requests/${encodeURIComponent(id)}/footprint`),
  linkCandidates: (id: string, kind: LinkKind, search: string) => call<LinkCandidate[]>(`${S}/requests/${encodeURIComponent(id)}/link-candidates${qs({ kind, search })}`),
  addLink: (id: string, body: { kind: LinkKind; refId: string; role?: 'BASELINE' | 'AFTER' }) => call<unknown>(`${S}/requests/${encodeURIComponent(id)}/links`, { method: 'POST', body: JSON.stringify(body) }),
  removeLink: (id: string, linkId: string) => call<unknown>(`${S}/requests/${encodeURIComponent(id)}/links/${encodeURIComponent(linkId)}`, { method: 'DELETE' }),
  markStep: (id: string, step: FootprintStepKey, notApplicable: boolean, reason?: string) =>
    call<Footprint>(`${S}/requests/${encodeURIComponent(id)}/footprint/${step}`, { method: 'PUT', body: JSON.stringify({ notApplicable, reason }) }),
  summary: () => call<Summary>(`${S}/summary`),
  assignees: () => call<Array<{ id: string; name: string; nameAr: string | null; email: string }>>(`${S}/assignees`),
  syncStatus: () => call<SyncInfo>(`${S}/sync-status`),
  settings: () => call<Settings>('/config/ea-services'),
  saveSettings: (body: Partial<Settings> & { jiraSync?: Partial<JiraSync> }) => call<Settings>('/config/ea-services', { method: 'PUT', body: JSON.stringify(body) }),
  async download(requestId: string, file: RequestFile) {
    const res = await fetch(`${API_BASE}${S}/requests/${encodeURIComponent(requestId)}/files/${encodeURIComponent(file.id)}`, { headers: auth() })
    if (!res.ok) return fail(res)
    const name = fileNameOf(res.headers.get('content-disposition'), file.fileName)
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url; a.download = name
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
    return name
  },
}

/** Name in the reader's language, with the other as fallback. */
export const nm = (x: { nameAr?: string | null; nameEn?: string | null } | null | undefined, isAR: boolean) => (x ? (isAR ? x.nameAr || x.nameEn : x.nameEn || x.nameAr) || '' : '')
export const label = (x: { labelAr: string; labelEn: string }, isAR: boolean) => (isAR ? x.labelAr || x.labelEn : x.labelEn || x.labelAr)
export const personName = (p: Person | null | undefined, isAR: boolean) => (p ? (isAR && p.nameAr ? p.nameAr : p.name) : '')
