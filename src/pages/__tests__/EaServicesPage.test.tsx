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
    expect(screen.getAllByRole('tab').map(x => x.textContent)).toEqual(['es.tab.catalogue', 'es.tab.mine'])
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
    await waitFor(() => expect(screen.getAllByRole('tab')).toHaveLength(5))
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
      'GET /ea-services/requests/r1': () => ok(detail({ status: 'DONE', statusCategory: 'DONE', actions: [], canSync: false, canAssign: false, admCycles: [{ id: 'c1', code: '2025-02', name: 'Business maturity cycle', status: 'COMPLETED' }] })),
    })
    render(<EaServicesPage />)
    expect(await screen.findByText('es.detail.adm_cycles')).toBeInTheDocument()
    expect(screen.getByText('2025-02 · Business maturity cycle')).toHaveAttribute('href', '/adm-cycles?cycle=c1')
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

  it('every static key the pages use has EN and Arabic', () => {
    const files = ['../EaServicesPage.tsx', '../easervices/Catalogue.tsx', '../easervices/RequestForm.tsx', '../easervices/RequestList.tsx', '../easervices/RequestDetail.tsx', '../easervices/Dashboard.tsx', '../easervices/SettingsPanel.tsx', '../easervices/shared.tsx', '../../components/Layout.tsx']
    const src = files.map(f => fs.readFileSync(path.resolve(__dirname, f), 'utf8')).join('\n')
    const keys = Array.from(new Set(Array.from(src.matchAll(/['"`]((?:es\.|nav\.easvc)[a-z_.]*)['"`]/g)).map(m => m[1]))).filter(k => !k.endsWith('.'))
    expect(keys.length).toBeGreaterThan(80)
    expect(keys.filter(k => !has(k))).toEqual([])
  })
  it('every dynamic family has EN and Arabic', () => {
    expect(ES_DYNAMIC_KEYS.filter(k => !has(k))).toEqual([])
  })
})
