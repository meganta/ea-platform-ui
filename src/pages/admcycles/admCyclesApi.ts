import { API_BASE, getToken } from '../../lib/api'

export const DOMAINS = ['BUSINESS', 'BENEFICIARY', 'APPLICATION', 'DATA', 'TECHNOLOGY', 'SECURITY'] as const
export type CycleDomain = typeof DOMAINS[number]
export const STATUSES = ['DRAFT', 'CHARTER_APPROVED', 'IN_PROGRESS', 'COMPLETED'] as const
export type CycleStatus = typeof STATUSES[number]
export const GAP_CATEGORIES = ['IMPROVE_EXISTING', 'PLANNED_IN_DT_ROADMAP', 'NEW_INITIATIVE'] as const
export const DECISIONS = ['ACQUIRE', 'CONSOLIDATE', 'SUSTAIN'] as const
export const COMPLEXITY = ['', 'FAVOURABLE', 'CHALLENGING', 'COMPLEX'] as const
export const PRIORITIES = ['HIGH', 'MEDIUM', 'LOW', 'WAITLIST'] as const
/** The committee's decision on an initiative ('' = not recorded); a rejected one is kept but never ranked or put on the roadmap. */
export const INIT_DECISIONS = ['', 'APPROVED', 'REJECTED'] as const
export const KINDS = ['CHARTER', 'DOMAIN', 'GAP_ANALYSIS', 'ROADMAP', 'CYCLE_DOCUMENT', 'COMPLETION_REPORT'] as const
export type DeliverableKind = typeof KINDS[number]
/** The prioritisation method of the EA roadmap: mandatory check, then six weighted criteria. */
export const MANDATORY = ['regulatory', 'committee', 'highRisk', 'prerequisite'] as const
export const CRITERIA = [
  { key: 'STRATEGIC_ALIGNMENT', weight: 25 }, { key: 'BUSINESS_VALUE', weight: 20 }, { key: 'COMPLIANCE_RISK', weight: 15 },
  { key: 'ARCHITECTURE_ENABLEMENT', weight: 15 }, { key: 'READINESS', weight: 15 }, { key: 'COST_EFFORT', weight: 10 },
] as const
export const STAGES = ['1', '2', '3', '4', '5', '6', '7'] as const

export interface Charter {
  overview: string; businessNeed: string; objective: string; justification: string
  expectedOutputs: Array<{ output: string; scopeItem: string; requirement: string }>
  horizontalScope: string[]; capabilities: string[]; viewpoints: string[]; requirements: string[]; stakeholders: string[]
  committee: Array<{ name: string; role: string; unit: string }>; timeline: Array<{ stage: string; start: string; end: string }>
  workPlan: string; communicationPlan: string
}
export interface DomainContent {
  purpose: string; components: Array<{ name: string; description: string; maturity: number | null; target: number | null; notes: string }>
  observations: Array<{ observation: string; impact: string }>
  recommendations: Array<{ component: string; title: string; note: string; current: string; candidates: string; decision: string; rationale: string }>
  principles: Array<{ title: string; statement: string }>; futureDirections: string[]; targetDesign: string
  addedComponents: Array<{ name: string; reason: string }>; crossDomain: Array<{ domain: string; linkage: string }>
  currentViewId: string | null; targetViewId: string | null
  referenceCheck?: ReferenceCheck | null
}
export interface ReferenceCheck {
  checkedAt: string; architectures: Array<{ id: string; name: string; version: string | null }>
  counts: { elements: number; implemented: number; notImplemented: number; unverified: number; notApplicable: number }
  health: { level: number | null; label: string | null; score: number | null; completeness: number | null; referenceCoverage: string | null } | null
  contradictions: number; applied: number
  rows: Array<{ component: string; status: string | null; implementedBy: string; maturity: number | null; outcome: string }>
}
export const STATE_OUTCOMES = ['CONSISTENT', 'RAISED', 'LOWERED', 'SET', 'UNRATED_IMPLEMENTED', 'UNVERIFIED', 'NOT_APPLICABLE', 'NOT_IN_REFERENCE', 'ADDED'] as const
export const REF_STATUSES = ['ALIGNED', 'PARTIALLY_ALIGNED', 'DEVIATION', 'GAP', 'NOT_ASSESSED', 'INSUFFICIENT_DATA', 'NOT_APPLICABLE', 'APPROVED_EXCEPTION'] as const
export interface StateRow {
  id: string; domain: string; componentIndex: number | null; component: string
  element: { architectureId: string; architectureName: string; stableKey: string; name: string; nameAr: string | null } | null
  status: string | null; implementedBy: string[]; recorded: number | null; proposed: number | null; outcome: typeof STATE_OUTCOMES[number]; change: boolean; preselect?: boolean
}
export interface DomainState {
  domain: CycleDomain; architectures: ReferenceCheck['architectures']; health: ReferenceCheck['health']; notes: string[]
  counts: ReferenceCheck['counts']; rows: StateRow[]; contradictions: number; changes: number; lastCheck: ReferenceCheck | null
}
export interface CurrentState { cycleId: string; status: CycleStatus; checkedAt: string; domains: DomainState[] }
export interface Initiative {
  code: string; name: string; sponsor: string; description: string; scope: string; priority: string; start: string; end: string
  alignment: string; existing: string; outcomes: string; steps: string[]; stakeholders: string[]; dependencies: string; achieved: string
  costCapex: string; costOpex: string; complexity: string
  decision?: string; decisionNote?: string
  mandatory?: Partial<Record<typeof MANDATORY[number], boolean>>
  scores?: Partial<Record<string, { score: number | null; reason: string }>>
}
export type Row = Record<string, string>
export interface Content {
  charter: Charter; dataCollection: string[]; domains: Partial<Record<CycleDomain, DomainContent>>
  trends: Row[]; emergingTech: Row[]; gaps: Row[]; initiatives: Initiative[]; prioritisation: string
  changeImpact: Row[]; kpis: Row[]; feedback: { buildingBlocks: Row[]; attributes: Row[]; viewpoints: Row[] }
  requirementStatus?: RequirementStatus[]
}
export const REQUIREMENT_STATUSES = ['APPROVED', 'IN_PROGRESS', 'MET', 'CHANGED', 'DEFERRED'] as const
export interface RequirementStatus { requirement: string; status: string; requestIds: string[]; note: string }
export interface Check { code: string; text: string }
export interface Priority { total: number | null; band: string | null; rank: number | null; mandatory: boolean; scored: number; rejected?: boolean }
export interface DomainMaturity { domain: string; components: number; assessed: number; current: number | null; target: number | null }
/** What the list knows of a cycle (backend cycle-facts.ts). */
export interface CycleFacts {
  start: string | null; end: string | null
  initiatives: { total: number; approved: number; rejected: number; high: number; topScore: number | null }
  gaps: { total: number; byCategory: Record<string, number>; byDomain: Record<string, number> }
  maturity: DomainMaturity[]
  deliverables: { issued: number; needed: number }
}
export interface CycleSummary {
  id: string; name: string; code: string; status: CycleStatus; domains: CycleDomain[]; stages: string[]
  strategicGoal: string; dtGoal: string; eaGoal: string; createdAt: string; deliverables: number; lastGenerated: string | null
  completedAt?: string | null; facts?: CycleFacts
}
export interface Cycle extends Omit<CycleSummary, 'deliverables' | 'lastGenerated' | 'facts'> {
  scenarioId: string | null; content: Content; charterApprovedAt: string | null; completedAt: string | null
  checks: { cycle: Check[]; charter: Check[] }; priority: Priority[]; canEdit: boolean
}
export interface Options {
  goals: { strategic: string[]; dt: string[]; ea: string[] }
  views: Array<{ id: string; name: string; nameAr: string | null; domains: string[] }>
  scenarios: Array<{ id: string; name: string; type: string; horizonDate: string | null }>
}
export const IMPACT_ACTIONS = ['INTRODUCE', 'REMOVE', 'MODIFY'] as const
export interface RecordedImpact { assetId: string; name: string; type: string; domain: string; action: string; note: string }
export interface Impact {
  scenario: { id: string; name: string } | null
  source?: 'SCENARIO' | 'RECORDED' | 'BOTH' | 'NONE'
  recorded?: RecordedImpact[]
  content: Array<{ name: string; type: string; domain: string; action: string; note?: string }>
  links: Array<{ source: string; target: string; type: string; action: string }>
  metaModel: Array<{ type: string; domain: string; objects: number; actions: string }>
  relationshipTypes: Array<{ type: string; links: number }>
}
export interface LinkedRequest {
  id: string; number: string; title: string; status: string; statusCategory: string; statusNameAr: string; statusNameEn: string
  serviceCode: string; serviceNameAr: string; serviceNameEn: string; createdAt: string; completedAt: string | null
}
export interface TemplateInfo {
  kind: DeliverableKind; format: 'DOCX' | 'PPTX'; nameAr: string; nameEn: string; stage: string; perDomain: boolean
  template: { fileName: string; size: number; uploadedAt: string; placeholders: number } | null
}
export interface DeliverableFile {
  id: string; kind: DeliverableKind | 'SUPPORTING'; domain: CycleDomain | null; version: number; fileName: string; size: number; format: string
  generatedAt: string; generatedBy: string | null; origin: 'GENERATED' | 'ORIGINAL'; issuedAt: string | null; note: string | null
}
export interface Rights { canEdit: boolean; canDelete: boolean }

export class ApiError extends Error {
  constructor(message: string, readonly problems: string[] = []) { super(message) }
}
const auth = (): Record<string, string> => (getToken() ? { Authorization: `Bearer ${getToken()}` } : {})
async function fail(res: Response): Promise<never> {
  const body = await res.json().catch(() => ({}))
  const m = body?.message
  if (m && typeof m === 'object' && !Array.isArray(m)) throw new ApiError(m.message || `HTTP ${res.status}`, Array.isArray(m.problems) ? m.problems : [])
  throw new ApiError(Array.isArray(m) ? m.join('; ') : m || `HTTP ${res.status}`, Array.isArray(body?.problems) ? body.problems : [])
}
async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const isForm = init.body instanceof FormData
  const res = await fetch(`${API_BASE}${path}`, { ...init, headers: { ...(isForm ? {} : { 'Content-Type': 'application/json' }), ...auth(), ...(init.headers || {}) } })
  if (!res.ok) return fail(res)
  return res.json()
}
export function fileNameOf(disposition: string | null, fallback: string): string {
  const m = /filename\*=UTF-8''([^;]+)/i.exec(disposition || '')
  if (m) { try { return decodeURIComponent(m[1]) } catch { /* fall through */ } }
  return fallback
}
async function save(path: string, fallback: string) {
  const res = await fetch(`${API_BASE}${path}`, { headers: auth() })
  if (!res.ok) return fail(res)
  const name = fileNameOf(res.headers.get('content-disposition'), fallback)
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return name
}

const B = '/adm-cycles'
const id = (x: string) => encodeURIComponent(x)
export const admApi = {
  me: () => call<Rights>(`${B}/me`),
  options: () => call<Options>(`${B}/options`),
  list: () => call<CycleSummary[]>(B),
  get: (cycleId: string) => call<Cycle>(`${B}/${id(cycleId)}`),
  create: (body: { name: string; code?: string; strategicGoal: string; dtGoal: string; eaGoal: string; domains: string[]; stages: string[]; description?: string }) =>
    call<Cycle>(B, { method: 'POST', body: JSON.stringify(body) }),
  update: (cycleId: string, body: Partial<{ name: string; code: string; strategicGoal: string; dtGoal: string; eaGoal: string; domains: string[]; stages: string[]; scenarioId: string | null }>) =>
    call<Cycle>(`${B}/${id(cycleId)}`, { method: 'PUT', body: JSON.stringify(body) }),
  remove: (cycleId: string) => call<{ deleted: boolean }>(`${B}/${id(cycleId)}`, { method: 'DELETE' }),
  saveSection: (cycleId: string, section: string, value: unknown, domain?: string) =>
    call<{ saved: boolean }>(`${B}/${id(cycleId)}/sections/${section}`, { method: 'PUT', body: JSON.stringify({ value, domain }) }),
  setStatus: (cycleId: string, status: CycleStatus) => call<Cycle>(`${B}/${id(cycleId)}/status`, { method: 'POST', body: JSON.stringify({ status }) }),
  prefill: (cycleId: string, what: 'components' | 'initiatives', domain?: string) =>
    call<{ components?: DomainContent['components']; initiatives?: Initiative[]; note?: string }>(`${B}/${id(cycleId)}/prefill?what=${what}${domain ? `&domain=${domain}` : ''}`),
  impact: (cycleId: string) => call<Impact>(`${B}/${id(cycleId)}/impact`),
  impactCandidates: (cycleId: string, search: string) => call<Array<{ id: string; name: string; assetType: string; domain: string | null }>>(`${B}/${id(cycleId)}/impact-candidates?search=${encodeURIComponent(search)}`),
  serviceRequests: (cycleId: string) => call<LinkedRequest[]>(`${B}/${id(cycleId)}/service-requests`),
  serviceRequestCandidates: (cycleId: string, search: string) => call<LinkedRequest[]>(`${B}/${id(cycleId)}/service-request-candidates?search=${encodeURIComponent(search)}`),
  linkServiceRequests: (cycleId: string, requestIds: string[]) => call<LinkedRequest[]>(`${B}/${id(cycleId)}/service-requests`, { method: 'PUT', body: JSON.stringify({ requestIds }) }),
  templates: () => call<TemplateInfo[]>(`${B}/templates`),
  uploadTemplate: (kind: DeliverableKind, file: File) => { const fd = new FormData(); fd.append('file', file); return call<TemplateInfo[]>(`${B}/templates/${kind}`, { method: 'POST', body: fd }) },
  removeTemplate: (kind: DeliverableKind) => call<TemplateInfo[]>(`${B}/templates/${kind}`, { method: 'DELETE' }),
  downloadTemplate: (t: TemplateInfo) => save(`${B}/templates/${t.kind}/file`, t.template?.fileName || `${t.kind}.${t.format.toLowerCase()}`),
  deliverables: (cycleId: string) => call<DeliverableFile[]>(`${B}/${id(cycleId)}/deliverables`),
  generate: (cycleId: string, kind: DeliverableKind, domain?: string) => call<DeliverableFile>(`${B}/${id(cycleId)}/deliverables`, { method: 'POST', body: JSON.stringify({ kind, domain }) }),
  uploadOriginal: (cycleId: string, kind: string, file: File, fields: { domain?: string; issuedAt?: string; note?: string }) => {
    const fd = new FormData(); fd.append('kind', kind)
    for (const [k, v] of Object.entries(fields)) if (v) fd.append(k, v)
    fd.append('file', file)
    return call<DeliverableFile>(`${B}/${id(cycleId)}/deliverables/original`, { method: 'POST', body: fd })
  },
  currentState: (cycleId: string) => call<CurrentState>(`${B}/${id(cycleId)}/current-state`),
  applyCurrentState: (cycleId: string, rows: string[]) => call<{ applied: number; check: CurrentState }>(`${B}/${id(cycleId)}/current-state/apply`, { method: 'POST', body: JSON.stringify({ rows }) }),
  download: (cycleId: string, f: DeliverableFile) => save(`${B}/${id(cycleId)}/deliverables/${id(f.id)}`, f.fileName),
}
