import * as fs from 'fs'
import * as path from 'path'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import EaServicesPage from '../EaServicesPage'
import { ES_DYNAMIC_KEYS, ES_TRANSLATIONS } from '../easervices/easvcStrings'
import { ApiError, fileNameOf } from '../easervices/easvcApi'

let mockParams = new URLSearchParams()
const mockSetParams = jest.fn((p: any) => { mockParams = new URLSearchParams(p) })
jest.mock('react-router-dom', () => ({ useSearchParams: () => [mockParams, mockSetParams] }), { virtual: true })
jest.mock('../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: false }) }))
jest.mock('../../components/HelpTip', () => () => <span>?</span>)
jest.mock('../../lib/api', () => ({ API_BASE: 'http://api', getToken: () => 'tok' }))

const wf = {
  statuses: [
    { code: 'AWAITING', nameAr: 'في انتظار', nameEn: 'Awaiting assessment', category: 'OPEN' },
    { code: 'DONE', nameAr: 'تم', nameEn: 'Assessed', category: 'DONE' },
  ],
  transitions: [
    { code: 'OPEN_REQUEST', nameAr: 'فتح طلب جديد', nameEn: 'Open a new request', from: [], to: 'AWAITING', performer: 'REQUESTER', inputs: [{ key: 'solution_designs', labelAr: 'وثائق', labelEn: 'Solution design documents', type: 'FILE', required: false }] },
    { code: 'ASSESS', nameAr: 'تقييم', nameEn: 'Assess compliance', from: ['AWAITING'], to: 'DONE', performer: 'EA_TEAM', inputs: [], commentRequired: true },
  ],
}
const service = (over: any = {}) => ({
  id: 's2', code: 'S02', nameAr: 'التحقق من الامتثال', nameEn: 'Compliance check', descriptionAr: 'وصف', descriptionEn: 'Measures compliance', serviceType: 'BOTH',
  ownerUnit: null, slaDays: 14, effectiveSlaDays: 14, active: true, workflow: wf, workflowSource: 'DOCUMENT', workflowVersion: 1, sortOrder: 20,
  openingInputs: wf.transitions[0].inputs, requestCount: 0, details: { goals: ['قياس مستوى الامتثال'], outputs: ['تقارير امتثال'] }, ...over,
})
const s06 = service({ id: 's6', code: 'S06', nameEn: 'EA development cycle', serviceType: 'INTERNAL' })
const detail = (over: any = {}) => ({
  id: 'r1', number: 'EAS-2026-0001', title: 'Check the ERP design', description: 'Please review', priority: 'MEDIUM', status: 'AWAITING', statusCategory: 'OPEN',
  statusNameAr: 'في انتظار', statusNameEn: 'Awaiting assessment', service: { id: 's2', code: 'S02', nameAr: 'x', nameEn: 'Compliance check', serviceType: 'BOTH', workflowVersion: 1 },
  workflowVersion: 1, workflowOutdated: false, requesterUserId: 'u1', requester: { name: 'Sara', nameAr: null, email: 's@x' }, onBehalfOf: null,
  assigneeUserId: null, assignee: null, values: {}, dueAt: '2026-12-29T10:00:00Z', overdue: false, createdAt: '2026-12-15T10:00:00Z', completedAt: null, closedAt: null,
  satisfaction: null, feedback: null, sync: { status: 'NOT_SYNCED', system: null, key: null, url: null, error: null, lastSyncedAt: null },
  path: [{ code: 'AWAITING', nameAr: '', nameEn: 'Awaiting assessment', category: 'OPEN', state: 'CURRENT' }, { code: 'DONE', nameAr: '', nameEn: 'Assessed', category: 'DONE', state: 'AHEAD' }],
  inputs: [{ ...wf.transitions[0].inputs[0], stepCode: 'OPEN_REQUEST' }],
  actions: [{ code: 'ASSESS', nameAr: '', nameEn: 'Assess compliance', to: 'DONE', performer: 'EA_TEAM', inputs: [], commentRequired: true, platform: false }, { code: 'REJECT', nameAr: '', nameEn: 'Reject request', to: 'REJECTED', performer: 'PLATFORM', inputs: [], commentRequired: true, platform: true }],
  canComment: true, canAssign: true, canRate: false, canSync: true,
  history: [{ id: 'h1', kind: 'CREATED', transitionCode: 'OPEN_REQUEST', transition: { nameAr: '', nameEn: 'Open a new request' }, fromStatus: null, toStatus: 'AWAITING', toStatusNameAr: '', toStatusNameEn: 'Awaiting assessment', comment: null, values: {}, actor: { name: 'Sara', nameAr: null, email: '' }, createdAt: '2026-12-15T10:00:00Z' }],
  files: [{ id: 'f1', inputKey: 'solution_designs', eventId: 'h1', fileName: 'erp-hld.pdf', mimeType: 'application/pdf', size: 3, uploadedBy: { name: 'Sara', nameAr: null, email: '' }, createdAt: '2026-12-15T10:00:00Z' }],
  ...over,
})

const ok = (body: any) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), headers: { get: () => null }, blob: () => Promise.resolve(new Blob(['x'])) })
function api(routes: Record<string, (init?: any) => any>) {
  const fn = jest.fn((url: string, init?: any) => {
    const key = `${init?.method || 'GET'} ${url.replace('http://api', '')}`
    const hit = Object.keys(routes).sort((a, b) => b.length - a.length).find(k => key === k || key.startsWith(k))
    if (!hit) return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({ message: `no route ${key}` }) })
    return routes[hit](init)
  })
  global.fetch = fn as any
  return fn
}
const RIGHTS_ALL = { request: true, view: true, process: true, approve: true, manage: true }
const RIGHTS_REQUESTER = { request: true, view: false, process: false, approve: false, manage: false }

beforeEach(() => {
  mockParams = new URLSearchParams(); mockSetParams.mockClear()
  ;(global as any).URL.createObjectURL = jest.fn(() => 'blob:x')
  ;(global as any).URL.revokeObjectURL = jest.fn()
})

describe('EaServicesPage', () => {
  it('shows the catalogue; a requester sees only catalogue and own requests, and internal services cannot be requested', async () => {
    api({ 'GET /ea-services/me': () => ok(RIGHTS_REQUESTER), 'GET /ea-services/catalogue': () => ok([service(), s06]) })
    render(<EaServicesPage />)
    await screen.findByText('Compliance check')
    expect(screen.getAllByRole('tab').map(x => x.textContent)).toEqual(['es.tab.catalogue', 'es.tab.procedures', 'es.tab.mine'])
    const s02 = within(screen.getByTestId('service-S02')); const s06card = within(screen.getByTestId('service-S06'))
    expect(s02.getByRole('button', { name: 'es.request' })).toBeInTheDocument()
    expect(s06card.getByText('es.internal_only')).toBeInTheDocument()
    expect(s06card.queryByRole('button', { name: 'es.request' })).toBeNull()
    fireEvent.click(s02.getByRole('button', { name: 'es.details' }))
    expect(screen.getByText('قياس مستوى الامتثال')).toBeInTheDocument()
    expect(screen.getByText('Assess compliance')).toBeInTheDocument()
  })

  it('managers see the work queue, service levels and settings tabs', async () => {
    api({ 'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service()]) })
    render(<EaServicesPage />)
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(6))
  })

  it('sends a request as multipart with the file under its input key, then opens it', async () => {
    const fn = api({
      'GET /ea-services/me': () => ok(RIGHTS_REQUESTER), 'GET /ea-services/catalogue': () => ok([service()]),
      'POST /ea-services/requests': () => ok(detail()),
    })
    render(<EaServicesPage />)
    fireEvent.click(await screen.findByText('es.request'))
    fireEvent.change(screen.getByLabelText('es.field.title'), { target: { value: 'Check the ERP design' } })
    fireEvent.change(screen.getByLabelText('es.field.description'), { target: { value: 'Please review' } })
    const file = new File(['%PDF'], 'erp-hld.pdf', { type: 'application/pdf' })
    fireEvent.change(screen.getByLabelText('Solution design documents (es.optional)'), { target: { files: [file] } })
    fireEvent.click(screen.getByText('es.submit'))
    await waitFor(() => expect(mockSetParams).toHaveBeenCalledWith({ tab: 'mine', request: 'r1' }))
    const call = fn.mock.calls.find(c => c[1]?.method === 'POST')!
    const fd = call[1].body as FormData
    expect(fd.get('serviceId')).toBe('s2')
    expect(fd.get('title')).toBe('Check the ERP design')
    expect((fd.get('solution_designs') as File).name).toBe('erp-hld.pdf')
    expect(call[1].headers['Content-Type']).toBeUndefined()
  })

  it('shows the server problems when a request is refused', async () => {
    api({
      'GET /ea-services/me': () => ok(RIGHTS_REQUESTER), 'GET /ea-services/catalogue': () => ok([service()]),
      'POST /ea-services/requests': () => Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve({ message: { message: 'The request is incomplete', problems: ['Solution design documents is required'] } }) }),
    })
    render(<EaServicesPage />)
    fireEvent.click(await screen.findByText('es.request'))
    fireEvent.change(screen.getByLabelText('es.field.title'), { target: { value: 'Check it' } })
    fireEvent.click(screen.getByText('es.submit'))
    expect(await screen.findByText('Solution design documents is required')).toBeInTheDocument()
  })

  it('opens a request, takes a step with its required comment, and downloads a file', async () => {
    mockParams = new URLSearchParams({ tab: 'queue', request: 'r1' })
    const fn = api({
      'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/assignees': () => ok([{ id: 'u2', name: 'Omar', nameAr: null, email: '' }]),
      'GET /ea-services/requests/r1/files/f1': () => ok({}),
      'GET /ea-services/requests/r1': () => ok(detail()),
      'POST /ea-services/requests/r1/steps': () => ok(detail({ status: 'DONE', statusCategory: 'DONE', statusNameEn: 'Assessed', actions: [] })),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('Check the ERP design')).toBeInTheDocument()
    expect(screen.getByText('erp-hld.pdf')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Assess compliance', { selector: 'button' }))
    const comment = screen.getByLabelText('es.detail.comment_required')
    expect(comment).toBeRequired()
    fireEvent.change(comment, { target: { value: 'Compliant with standards' } })
    fireEvent.click(screen.getByText('es.detail.take_step: Assess compliance'))
    await screen.findByText('es.detail.finished')
    const step = fn.mock.calls.find(c => String(c[0]).endsWith('/steps'))!
    expect((step[1].body as FormData).get('transition')).toBe('ASSESS')
    expect((step[1].body as FormData).get('comment')).toBe('Compliant with standards')
    fireEvent.click(screen.getByText('erp-hld.pdf'))
    await waitFor(() => expect(fn.mock.calls.some(c => String(c[0]).endsWith('/files/f1'))).toBe(true))
  })

  it('lets the requester rate a completed request', async () => {
    mockParams = new URLSearchParams({ tab: 'mine', request: 'r1' })
    const fn = api({
      'GET /ea-services/me': () => ok(RIGHTS_REQUESTER), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/requests/r1': () => ok(detail({ status: 'DONE', statusCategory: 'DONE', actions: [], canRate: true, canSync: false, canAssign: false })),
      'POST /ea-services/requests/r1/rating': () => ok(detail({ status: 'DONE', statusCategory: 'DONE', actions: [], satisfaction: 4, canRate: false })),
    })
    render(<EaServicesPage />)
    await screen.findByText('es.detail.rate')
    fireEvent.click(screen.getByLabelText('4'))
    fireEvent.click(screen.getByText('es.detail.send_rating'))
    await screen.findByText('es.detail.rating')
    const call = fn.mock.calls.find(c => String(c[0]).endsWith('/rating'))!
    expect(JSON.parse(call[1].body)).toEqual({ rating: 4 })
  })

  it('shows the ADM cycles that record the request, linking to each', async () => {
    mockParams = new URLSearchParams({ tab: 'mine', request: 'r1' })
    api({
      'GET /ea-services/me': () => ok(RIGHTS_REQUESTER), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/requests/r1': () => ok(detail({ status: 'DONE', statusCategory: 'DONE', actions: [], canSync: false, canAssign: false, admCycles: [{ id: 'c1', code: '2025-02', name: 'Business maturity cycle', status: 'COMPLETED', requirements: [{ requirement: 'REQ-01 Automate EA services', status: 'MET' }] }] })),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('es.detail.adm_cycles')).toBeInTheDocument()
    expect(screen.getByText('2025-02 · Business maturity cycle')).toHaveAttribute('href', '/adm-cycles?cycle=c1')
    expect(screen.getByText('REQ-01 Automate EA services')).toBeInTheDocument()
    expect(screen.getByText(/ac\.rs\.st\.MET/)).toBeInTheDocument()
  })

  it('shows service level figures', async () => {
    mockParams = new URLSearchParams({ tab: 'dashboard' })
    const fig = { total: 3, open: 1, overdue: 1, completed: 2, closed: 0, onTime: { met: 1, of: 2 }, avgDaysToComplete: 6, satisfaction: { average: 4, responses: 2 } }
    api({
      'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/summary': () => ok({ totals: fig, byService: [{ ...fig, serviceId: 's2', code: 'S02', nameAr: '', nameEn: 'Compliance check' }] }),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('es.dash.by_service')).toBeInTheDocument()
    expect(screen.getAllByText('4 / 5').length).toBeGreaterThan(0)
  })

  it('settings: edits a service workflow and saves it; Jira says when it is not set up', async () => {
    mockParams = new URLSearchParams({ tab: 'settings' })
    const fn = api({
      'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /config/ea-services': () => ok({ defaultSlaDays: 10, jiraSync: { enabled: false, projectKey: '', issueType: 'Task', statusMap: {}, labels: ['archmind-ea-service'] } }),
      'GET /ea-services/sync-status': () => ok({ provider: { system: 'JIRA', configured: false, reason: 'x', baseUrl: null }, settings: {}, requests: {} }),
      'PUT /ea-services/catalogue/s2': () => ok(service()),
      'GET /ea-services/catalogue/procedures/preview': () => ok([]),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('es.set.jira_not_configured')).toBeInTheDocument()
    fireEvent.click(await screen.findByText('es.set.edit'))
    fireEvent.change(screen.getByLabelText('es.set.name_en', { selector: '#es-tr-en-1' }), { target: { value: 'Assess compliance with NORA' } })
    fireEvent.click(screen.getByText('es.set.save_service'))
    await waitFor(() => expect(fn.mock.calls.some(c => c[1]?.method === 'PUT')).toBe(true))
    const put = fn.mock.calls.find(c => c[1]?.method === 'PUT')!
    expect(JSON.parse(put[1].body).workflow.transitions[1].nameEn).toBe('Assess compliance with NORA')
  })

  const P044 = { code: 'OS-2-21-044', nameAr: 'إدارة الاحتياج', nameEn: 'EA demand and change request management' }
  const procWf = {
    statuses: [
      { code: 'P044_RECEIVE', nameAr: 'استلام', nameEn: 'Receive the request', category: 'IN_PROGRESS', process: P044, roleEn: 'EA specialist', roleAr: 'أخصائي', days: 1, systems: ['Jira'] },
      { code: 'P044_DONE', nameAr: 'تمت', nameEn: 'Request approved', category: 'DONE', process: P044 },
    ],
    transitions: [
      { code: 'OPEN_044', nameAr: 'رفع', nameEn: 'Raise a demand', from: [], to: 'P044_RECEIVE', performer: 'REQUESTER', inputs: [], process: P044 },
      { code: 'P044_RECEIVE_O1', nameAr: 'مكتمل', nameEn: 'Request complete', from: ['P044_RECEIVE'], to: 'P044_DONE', performer: 'EA_TEAM', inputs: [], process: P044 },
      { code: 'P044_RECEIVE_O2', nameAr: 'غير مكتمل', nameEn: 'Request incomplete', from: ['P044_RECEIVE'], to: 'P044_DONE', performer: 'EA_TEAM', inputs: [], commentRequired: true, process: P044 },
    ],
  }

  it('the catalogue shows which procedures a service runs and its flow by procedure, with roles, days and outcomes', async () => {
    api({ 'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service({ code: 'S04', workflow: procWf, workflowSource: 'PROCESS', processes: [P044] })]) })
    render(<EaServicesPage />)
    expect(await screen.findByText(/es.proc.runs_by/)).toBeInTheDocument()
    fireEvent.click(screen.getByText('es.details'))
    expect(screen.getByText('EA demand and change request management')).toBeInTheDocument()
    expect(screen.getByText(/EA specialist · es.proc.days · Jira/)).toBeInTheDocument()
    expect(screen.getByText(/Request complete \/ Request incomplete/)).toBeInTheDocument()
  })

  it('the procedures tab lists each procedure with its services, Repository object and steps', async () => {
    mockParams = new URLSearchParams({ tab: 'procedures' })
    api({
      'GET /ea-services/me': () => ok(RIGHTS_REQUESTER), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/procedures': () => ok([
        { ...P044, documentedCode: 'OS-2-21-044', trigger: 'REQUEST', endAr: 'تمت', endEn: 'Request approved', usualDays: 13, services: ['S04'], calledBy: [],
          repositoryAsset: { id: 'a1', name: 'x', assetCode: 'BP00008' },
          steps: [
            { key: 'receive', kind: 'TASK', nameAr: '', nameEn: 'Receive the request', roleAr: '', roleEn: 'EA specialist', days: 1, systems: ['Jira'], call: null, next: null, options: [{ labelAr: '', labelEn: 'Request complete', next: 'exception' }, { labelAr: '', labelEn: 'Request incomplete', next: 'END' }] },
            { key: 'exception', kind: 'CALL', nameAr: '', nameEn: 'EA compliance exception governance', roleAr: null, roleEn: null, days: null, systems: [], call: 'OS-2-21-041', next: 'END', options: [] },
          ] },
        { code: 'PROC-SOL', documentedCode: null, nameAr: '', nameEn: 'Architecture solution compliance review', trigger: 'REQUEST', endAr: '', endEn: 'Done', usualDays: null, services: ['S02'], calledBy: [], repositoryAsset: null, steps: [] },
      ]),
    })
    render(<EaServicesPage />)
    const card = await screen.findByTestId('procedure-OS-2-21-044')
    expect(within(card).getByText('es.proc.open_repo (BP00008)').closest('a')).toHaveAttribute('href', '/repository?asset=a1')
    fireEvent.click(within(card).getByText('es.proc.show_steps'))
    expect(within(card).getByText('Request complete → EA compliance exception governance')).toBeInTheDocument()
    expect(within(card).getByText('Request incomplete → Request approved')).toBeInTheDocument()
    const sol = screen.getByTestId('procedure-PROC-SOL')
    expect(within(sol).getByText('es.proc.no_code')).toBeInTheDocument()
    expect(within(sol).getByText('es.proc.not_in_repo')).toBeInTheDocument()
  })

  it('a request run by procedures shows its progress grouped by procedure', async () => {
    mockParams = new URLSearchParams({ tab: 'mine', request: 'r1' })
    api({
      'GET /ea-services/me': () => ok(RIGHTS_REQUESTER), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/requests/r1': () => ok(detail({ actions: [], canSync: false, canAssign: false, path: [
        { code: 'P044_RECEIVE', nameAr: '', nameEn: 'Receive the request', category: 'IN_PROGRESS', state: 'CURRENT', process: P044, roleEn: 'EA specialist', roleAr: '', days: 1 },
        { code: 'P044_DONE', nameAr: '', nameEn: 'Request approved', category: 'DONE', state: 'AHEAD', process: P044 },
      ] })),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('EA demand and change request management')).toBeInTheDocument()
    expect(screen.getByText('Receive the request').closest('li')).toHaveAttribute('aria-current', 'step')
    expect(screen.getByText('EA specialist · es.proc.days')).toBeInTheDocument()
  })

  it('settings: previews and runs the chosen services by their procedures, or back to the guide flow', async () => {
    mockParams = new URLSearchParams({ tab: 'settings' })
    const preview = [
      { id: 's4', code: 'S04', nameAr: '', nameEn: 'Change impact study', current: { source: 'DOCUMENT', version: 1, statuses: 7, steps: 7, slaDays: 14, processes: [] }, proposed: { statuses: 23, steps: 32, slaDays: 13, processes: [P044] }, runningRequests: 2, jiraMappingsUnmatched: 3 },
      { id: 's7', code: 'S07', nameAr: '', nameEn: 'Asset development', current: { source: 'PROCESS', version: 2, statuses: 6, steps: 8, slaDays: 20, processes: [] }, proposed: { statuses: 6, steps: 8, slaDays: 20, processes: [] }, runningRequests: 0, jiraMappingsUnmatched: 0 },
    ]
    const fn = api({
      'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/catalogue/procedures/preview': () => ok(preview),
      'POST /ea-services/catalogue/procedures/apply': () => ok({ applied: [{ code: 'S04', source: 'PROCESS', version: 2, statuses: 23, steps: 32, slaDays: 13 }] }),
      'GET /config/ea-services': () => ok({ defaultSlaDays: 10, jiraSync: { enabled: false, projectKey: '', issueType: 'Task', statusMap: {}, labels: [] } }),
      'GET /ea-services/sync-status': () => ok({ provider: { system: 'JIRA', configured: false, reason: 'x', baseUrl: null }, settings: {}, requests: {} }),
    })
    window.confirm = jest.fn(() => true)
    render(<EaServicesPage />)
    expect(await screen.findByText('es.proc.jira_unmatched')).toBeInTheDocument()
    // Services already run by their procedures are not pre-selected.
    expect(screen.getByLabelText('S04 · Change impact study')).toBeChecked()
    expect(screen.getByLabelText('S07 · Asset development')).not.toBeChecked()
    fireEvent.click(screen.getByText('es.proc.apply'))
    await screen.findByText('es.proc.applied')
    const post = fn.mock.calls.find(c => c[1]?.method === 'POST')!
    expect(JSON.parse(post[1].body)).toEqual({ serviceCodes: ['S04'], source: 'PROCESS' })
  })

  it('reads Arabic file names and API errors with problems', () => {
    expect(fileNameOf(`attachment; filename*=UTF-8''${encodeURIComponent('تقرير.pdf')}`, 'x')).toBe('تقرير.pdf')
    expect(new ApiError('bad', ['a']).problems).toEqual(['a'])
  })
})

describe('EA Services strings', () => {
  const has = (k: string) => { const v = ES_TRANSLATIONS[k]; return !!v && !!v.EN.trim() && /[؀-ۿ]/.test(v.AR) }
  it('shows an imported request with its source, readable fields and no platform keys', async () => {
    mockParams = new URLSearchParams({ tab: 'queue', request: 'r1' })
    api({
      'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/assignees': () => ok([]),
      'GET /ea-services/requests/r1': () => ok(detail({
        status: 'DONE', statusCategory: 'DONE', actions: [], files: [],
        values: { requestingUnit: 'Programs', quarter: 'Q1', _import: { source: 'EA Request Tracker 2025', sourceRef: '2025#1' } },
        history: [{ id: 'h1', kind: 'IMPORTED', transitionCode: null, transition: null, fromStatus: null, toStatus: 'DONE', toStatusNameAr: '', toStatusNameEn: 'Assessed', comment: 'Imported', values: null, actor: { name: 'Admin', nameAr: null, email: '' }, createdAt: '2025-01-05T00:00:00Z' }],
      })),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('es.detail.imported')).toBeInTheDocument()
    expect(screen.getByText('Programs')).toBeInTheDocument()
    expect(screen.getByText('es.history.IMPORTED')).toBeInTheDocument()
    expect(screen.queryByText('_import')).not.toBeInTheDocument()
  })

  it('shows steps recorded from before ArchMind with who did each one and who took part', async () => {
    mockParams = new URLSearchParams({ tab: 'queue', request: 'r1' })
    api({
      'GET /ea-services/me': () => ok(RIGHTS_ALL), 'GET /ea-services/catalogue': () => ok([service()]),
      'GET /ea-services/assignees': () => ok([]),
      'GET /ea-services/requests/r1': () => ok(detail({
        status: 'DONE', statusCategory: 'DONE', actions: [], files: [],
        history: [{
          id: 'h1', kind: 'RECORDED', transitionCode: 'PSCOPE_REVIEW_O1', transition: { nameAr: 'لا توجد ملاحظات', nameEn: 'No comments' }, fromStatus: 'PSCOPE_REVIEW', toStatus: 'PSCOPE_COMMITTEE',
          toStatusNameAr: '', toStatusNameEn: 'Present the charter to the committee', comment: null, values: {}, actor: { name: 'RAED ALSULAMAN', nameAr: null, email: '' }, createdAt: '2025-01-12T00:00:00Z',
          recorded: true, performedBy: { name: 'RAED ALSULAMAN', roleEn: 'Head of Digital EA' }, participants: [{ name: 'Mohammed Rabee', roleEn: 'EA specialist' }],
        }],
      })),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('es.history.recorded_badge')).toBeInTheDocument()
    expect(screen.getByText(/RAED ALSULAMAN \(Head of Digital EA\)/)).toBeInTheDocument()
    expect(screen.getByText(/Mohammed Rabee \(EA specialist\)/)).toBeInTheDocument()
    expect(screen.getByText('2025-01-12')).toBeInTheDocument()
  })

  it('every static key the pages use has EN and Arabic', () => {
    const files = ['../EaServicesPage.tsx', '../easervices/Catalogue.tsx', '../easervices/RequestForm.tsx', '../easervices/RequestList.tsx', '../easervices/RequestDetail.tsx', '../easervices/Dashboard.tsx', '../easervices/SettingsPanel.tsx', '../easervices/shared.tsx', '../easervices/ChangeFootprint.tsx', '../../components/Layout.tsx']
    const src = files.map(f => fs.readFileSync(path.resolve(__dirname, f), 'utf8')).join('\n')
    const keys = Array.from(new Set(Array.from(src.matchAll(/['"`]((?:es\.|nav\.easvc)[a-z_.]*)['"`]/g)).map(m => m[1]))).filter(k => !k.endsWith('.'))
    expect(keys.length).toBeGreaterThan(80)
    expect(keys.filter(k => !has(k))).toEqual([])
  })
  it('every dynamic family has EN and Arabic', () => {
    expect(ES_DYNAMIC_KEYS.filter(k => !has(k))).toEqual([])
  })
})
