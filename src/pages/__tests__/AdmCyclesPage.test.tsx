import * as fs from 'fs'
import * as path from 'path'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AdmCyclesPage from '../AdmCyclesPage'
import { AC_DYNAMIC_KEYS, AC_TRANSLATIONS } from '../admcycles/admCyclesStrings'

let mockParams = new URLSearchParams()
const mockSetParams = jest.fn((p: any) => { mockParams = new URLSearchParams(p) })
jest.mock('react-router-dom', () => ({ useSearchParams: () => [mockParams, mockSetParams] }), { virtual: true })
jest.mock('../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: false }) }))
jest.mock('../../components/HelpTip', () => () => <span>?</span>)
jest.mock('../../lib/api', () => ({ API_BASE: 'http://api', getToken: () => 'tok' }))

const emptyDomain = { purpose: '', components: [{ name: 'Storage', description: '', maturity: 3, target: 4, notes: '' }], observations: [], recommendations: [], principles: [], futureDirections: [], targetDesign: '', addedComponents: [], crossDomain: [], currentViewId: null, targetViewId: null }
const charter = { overview: '', businessNeed: '', objective: '', justification: '', expectedOutputs: [], horizontalScope: [], capabilities: [], viewpoints: [], requirements: [], stakeholders: [], committee: [], timeline: [], workPlan: '', communicationPlan: '' }
const cycle = (over: any = {}) => ({
  id: 'c1', name: 'Integrate the training platform with the employment platform', code: '2026-H1', status: 'DRAFT', domains: ['DATA'], stages: ['1', '2', '6'], scenarioId: null,
  strategicGoal: 'SO9', dtGoal: 'DT', eaGoal: 'EA', createdAt: '2026-01-01T00:00:00Z', charterApprovedAt: null, completedAt: null, canEdit: true,
  content: { charter, dataCollection: [], domains: { DATA: emptyDomain }, trends: [], emergingTech: [], gaps: [], prioritisation: '', changeImpact: [], kpis: [], feedback: { buildingBlocks: [], attributes: [], viewpoints: [] },
    initiatives: [{ code: 'I01', name: 'AIOps', sponsor: 'IT', description: '', scope: '', priority: 'MEDIUM', start: '2026-H1', end: '2027-H1', alignment: '', existing: '', outcomes: '', steps: [], stakeholders: [], dependencies: '', achieved: '', costCapex: '', costOpex: '', complexity: '', mandatory: {}, scores: {} }] },
  checks: { cycle: [], charter: [{ code: 'NO_OUTPUTS', text: 'x' }] }, priority: [{ total: 87, band: 'HIGH', rank: 1, mandatory: false, scored: 6 }],
  ...over,
})
const templates = [
  { kind: 'CHARTER', format: 'DOCX', nameAr: 'ميثاق', nameEn: 'Cycle charter', stage: '1', perDomain: false, template: { fileName: 'charter.docx', size: 2048, uploadedAt: '2026-12-01T00:00:00Z', placeholders: 40 } },
  { kind: 'ROADMAP', format: 'PPTX', nameAr: 'خارطة', nameEn: 'EA roadmap update', stage: '6', perDomain: false, template: null },
]
const ok = (body: any) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), headers: { get: () => null }, blob: () => Promise.resolve(new Blob(['x'])) })
const bad = (status: number, body: any) => Promise.resolve({ ok: false, status, json: () => Promise.resolve(body) })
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
const base = {
  'GET /adm-cycles/me': () => ok({ canEdit: true, canDelete: false }),
  'GET /adm-cycles/options': () => ok({ goals: { strategic: ['SO9'], dt: ['DT'], ea: ['EA'] }, views: [], scenarios: [{ id: 's1', name: 'Target 2027', type: 'TARGET', horizonDate: null }] }),
  'GET /adm-cycles/templates': () => ok(templates),
}

beforeEach(() => {
  mockParams = new URLSearchParams(); mockSetParams.mockClear()
  global.URL.createObjectURL = jest.fn(() => 'blob:x'); global.URL.revokeObjectURL = jest.fn()
})

describe('AdmCyclesPage', () => {
  it('lists cycles with their status, domains and deliverables', async () => {
    api({ ...base, 'GET /adm-cycles': () => ok([{ ...cycle(), deliverables: 3, lastGenerated: '2026-12-10T08:00:00Z' }]) })
    render(<AdmCyclesPage />)
    expect(await screen.findByText(cycle().name)).toBeInTheDocument()
    expect(screen.getByText('ac.status.DRAFT')).toBeInTheDocument()
    expect(screen.getByText('ac.domain.DATA')).toBeInTheDocument()
    expect(screen.getByText(/ac.deliverables_count: 3/)).toBeInTheDocument()
    fireEvent.click(screen.getByText(cycle().name))
    expect(mockSetParams).toHaveBeenCalledWith({ cycle: 'c1' })
  })

  it('creates a cycle and shows the DGA problems the server refuses it for', async () => {
    let n = 0
    const fetch = api({ ...base, 'GET /adm-cycles': () => ok([]),
      'POST /adm-cycles': () => (++n === 1 ? bad(400, { message: { message: 'refused', problems: ['NAME_GENERIC'] } }) : ok(cycle())) })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText(/ac.new/))
    fireEvent.change(screen.getByLabelText('ac.f.strategicGoal'), { target: { value: 'SO9' } })
    fireEvent.change(screen.getByLabelText('ac.f.dtGoal'), { target: { value: 'DT' } })
    fireEvent.change(screen.getByLabelText('ac.f.eaGoal'), { target: { value: 'EA' } })
    fireEvent.change(screen.getByLabelText('ac.f.name'), { target: { value: 'EA development cycle' } })
    fireEvent.click(screen.getByLabelText('ac.domain.DATA'))
    fireEvent.click(screen.getByText('ac.create.submit'))
    expect(await screen.findByText('ac.problem.NAME_GENERIC')).toBeInTheDocument()
    const body = JSON.parse(fetch.mock.calls.find(c => c[1]?.method === 'POST')![1].body)
    expect(body).toMatchObject({ name: 'EA development cycle', strategicGoal: 'SO9', domains: ['DATA'], stages: ['2', '4', '5', '6'] })
    fireEvent.change(screen.getByLabelText('ac.f.name'), { target: { value: 'Integrate the training platform with the employment platform' } })
    fireEvent.click(screen.getByText('ac.create.submit'))
    await waitFor(() => expect(mockSetParams).toHaveBeenCalledWith({ cycle: 'c1' }))
  })

  it('opens a cycle: charter checks, approving the charter, and the initiative ranks computed by the platform', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'POST /adm-cycles/c1/status': () => bad(400, { message: { message: 'checks', problems: ['NO_OUTPUTS'] } }) })
    render(<AdmCyclesPage />)
    expect(await screen.findByText(cycle().name)).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.move.CHARTER_APPROVED'))
    expect(await screen.findByText('ac.problem.NO_OUTPUTS')).toBeInTheDocument()
    expect(JSON.parse(fetch.mock.calls.find(c => c[0].endsWith('/status'))![1].body)).toEqual({ status: 'CHARTER_APPROVED' })
    fireEvent.click(screen.getByText('ac.ws.charter'))
    expect(await screen.findByText('ac.charter_checks')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.ws.initiatives'))
    expect(await screen.findByText(/ac.priority.HIGH · 87\/100 · #1/)).toBeInTheDocument()
  })

  it('saves an initiative\'s prioritisation scores', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'PUT /adm-cycles/c1/sections/': () => ok({ saved: true }) })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.initiatives'))
    fireEvent.change(await screen.findByLabelText(/ac.crit.STRATEGIC_ALIGNMENT/), { target: { value: '5' } })
    fireEvent.click(screen.getByLabelText('ac.mand.regulatory'))
    fireEvent.click(screen.getAllByText('ac.save')[0])
    await waitFor(() => expect(fetch.mock.calls.some(c => c[0].endsWith('/sections/initiatives'))).toBe(true))
    const sent = JSON.parse(fetch.mock.calls.find(c => c[0].endsWith('/sections/initiatives'))![1].body).value[0]
    expect(sent.scores.STRATEGIC_ALIGNMENT).toEqual({ score: 5, reason: '' })
    expect(sent.mandatory.regulatory).toBe(true)
  })

  it('records a rejected initiative with its reason and shows it is not ranked', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'PUT /adm-cycles/c1/sections/': () => ok({ saved: true }) })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.initiatives'))
    fireEvent.change(await screen.findByLabelText('ac.f.decision'), { target: { value: 'REJECTED' } })
    expect(screen.getByText('ac.rejected_not_ranked')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('ac.f.decisionNote'), { target: { value: 'Not approved by the committee' } })
    fireEvent.click(screen.getAllByText('ac.save')[0])
    await waitFor(() => expect(fetch.mock.calls.some(c => c[0].endsWith('/sections/initiatives'))).toBe(true))
    const sent = JSON.parse(fetch.mock.calls.find(c => c[0].endsWith('/sections/initiatives'))![1].body).value[0]
    expect(sent).toMatchObject({ decision: 'REJECTED', decisionNote: 'Not approved by the committee' })
  })

  it('generates a deliverable, keeps its versions and downloads them', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const file = { id: 'f2', kind: 'CHARTER', domain: null, version: 2, fileName: '2026-H1_Charter_v2.0.docx', size: 10, format: 'DOCX', generatedAt: '2026-12-16T09:30:00Z', generatedBy: 'Mohamed' }
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'GET /adm-cycles/c1/deliverables': () => ok([{ ...file, id: 'f1', version: 1, fileName: '2026-H1_Charter_v1.0.docx' }]),
      'POST /adm-cycles/c1/deliverables': () => ok(file), 'GET /adm-cycles/c1/deliverables/': () => ok({}) })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.deliverables'))
    expect(await screen.findByText('2026-H1_Charter_v1.0.docx')).toBeInTheDocument()
    expect(screen.getAllByText('ac.tpl.none_generate').length).toBeGreaterThan(0) // kinds with no template
    fireEvent.click(screen.getAllByText('ac.generate')[0])
    expect(await screen.findByText('2026-H1_Charter_v2.0.docx')).toBeInTheDocument()
    expect(JSON.parse(fetch.mock.calls.find(c => c[1]?.method === 'POST')![1].body)).toEqual({ kind: 'CHARTER' })
    await waitFor(() => expect(fetch.mock.calls.some(c => c[0].endsWith('/deliverables/f2'))).toBe(true))
  })

  it('shows original files with their issue date and adds one', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const orig = { id: 'o1', kind: 'CHARTER', domain: null, version: 1, fileName: 'ميثاق 2024.docx', size: 10, format: 'DOCX', generatedAt: '2026-12-17T09:00:00Z', generatedBy: null, origin: 'ORIGINAL', issuedAt: '2024-01-20T00:00:00Z', note: null }
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'GET /adm-cycles/c1/deliverables': () => ok([orig]),
      'POST /adm-cycles/c1/deliverables/original': () => ok({ ...orig, id: 'o2', kind: 'SUPPORTING', fileName: 'study.pdf', format: 'PDF', note: 'automation study' }) })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.deliverables'))
    expect(await screen.findByText('ميثاق 2024.docx')).toBeInTheDocument()
    expect(screen.getByText('ac.original')).toBeInTheDocument()
    expect(screen.getByText(/ac.issued 2024-01-20/)).toBeInTheDocument()
    const adds = screen.getAllByText(/ac.add_original/)
    fireEvent.click(adds[adds.length - 1])
    fireEvent.change(screen.getByLabelText('ac.file'), { target: { files: [new File(['x'], 'study.pdf')] } })
    fireEvent.change(screen.getByLabelText('ac.file_note'), { target: { value: 'automation study' } })
    fireEvent.click(screen.getAllByText('ac.save').slice(-1)[0])
    expect(await screen.findByText('study.pdf')).toBeInTheDocument()
    expect(screen.getByText('study.pdf').parentElement!.textContent).not.toMatch(/v1/) // supporting documents are not versions of one file
    const body = fetch.mock.calls.find(c => c[0].endsWith('/deliverables/original'))![1].body as FormData
    expect(body.get('kind')).toBe('SUPPORTING')
    expect(body.get('note')).toBe('automation study')
  })

  it('records the Repository objects a past cycle changes', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    let impact: any = { scenario: null, source: 'NONE', recorded: [], content: [], links: [], metaModel: [], relationshipTypes: [] }
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'GET /adm-cycles/c1/impact': () => ok(impact),
      'GET /adm-cycles/c1/impact-candidates': () => ok([{ id: 'a1', name: 'Subol', assetType: 'Application', domain: 'APPLICATION' }]),
      'PUT /adm-cycles/c1/sections/repositoryImpact': () => { impact = { ...impact, source: 'RECORDED', recorded: [{ assetId: 'a1', name: 'Subol', type: 'Application', domain: 'APPLICATION', action: 'REMOVE', note: '' }], content: [{ name: 'Subol', type: 'Application', domain: 'APPLICATION', action: 'REMOVE', note: '' }], metaModel: [{ type: 'Application', domain: 'APPLICATION', objects: 1, actions: 'REMOVE' }] }; return ok({ saved: true }) } })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.impact'))
    expect(await screen.findByText('ac.impact.no_scenario')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('ac.impact.search'), { target: { value: 'Sub' } })
    fireEvent.click(await screen.findByText('+ Subol', {}, { timeout: 2000 }))
    fireEvent.change(screen.getByLabelText('ac.f.action'), { target: { value: 'REMOVE' } })
    fireEvent.click(screen.getByText('ac.save'))
    await waitFor(() => expect(fetch.mock.calls.some(c => c[0].endsWith('/sections/repositoryImpact'))).toBe(true))
    expect(JSON.parse(fetch.mock.calls.find(c => c[0].endsWith('/sections/repositoryImpact'))![1].body).value).toEqual([{ assetId: 'a1', action: 'REMOVE', note: '' }])
    expect(await screen.findByText('ac.impact.meta')).toBeInTheDocument()
  })

  it('links the EA Services requests that ran the cycle, also when it is completed, and unlinks one', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const req = (id: string, number: string) => ({ id, number, title: 'ADM Cycle 2025 First Half', status: 'CYCLE_CLOSED', statusCategory: 'DONE', statusNameAr: 'إغلاق الدورة', statusNameEn: 'Cycle closed', serviceCode: 'S06', serviceNameAr: 'دورة', serviceNameEn: 'EA development cycle', createdAt: '2025-01-01T00:00:00Z', completedAt: '2025-06-30T00:00:00Z' })
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle({ status: 'COMPLETED' })),
      'GET /adm-cycles/c1/service-requests': () => ok([req('r1', 'EAS-2025-0001')]),
      'GET /adm-cycles/c1/service-request-candidates': () => ok([req('r1', 'EAS-2025-0001'), req('r2', 'EAS-2025-0069')]),
      'PUT /adm-cycles/c1/service-requests': (init: any) => ok(JSON.parse(init.body).requestIds.map((id: string) => req(id, id === 'r1' ? 'EAS-2025-0001' : 'EAS-2025-0069'))) })
    render(<AdmCyclesPage />)
    expect(await screen.findByText('EAS-2025-0001')).toHaveAttribute('href', '/ea-services?request=r1')
    expect(screen.getByText(/ac.req.completed 2025-06-30/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('ac.req.search'), { target: { value: 'cycle' } })
    const add = await screen.findByText('+ EAS-2025-0069 · ADM Cycle 2025 First Half')
    expect(screen.queryByText('+ EAS-2025-0001 · ADM Cycle 2025 First Half')).not.toBeInTheDocument()
    fireEvent.click(add)
    expect(await screen.findByText('EAS-2025-0069')).toBeInTheDocument()
    const puts = () => fetch.mock.calls.filter(c => c[1]?.method === 'PUT').map(c => JSON.parse(c[1].body).requestIds)
    expect(puts()).toEqual([['r1', 'r2']])
    fireEvent.click(screen.getAllByText('ac.req.unlink')[0])
    await waitFor(() => expect(puts()[1]).toEqual(['r2']))
  })

  it('shows the templates and uploads one', async () => {
    mockParams = new URLSearchParams({ tab: 'templates' })
    const fetch = api({ ...base, 'GET /adm-cycles': () => ok([]), 'POST /adm-cycles/templates/ROADMAP': () => ok(templates.map(x => x.kind === 'ROADMAP' ? { ...x, template: { fileName: 'r.pptx', size: 1024, uploadedAt: '2026-12-16T00:00:00Z', placeholders: 12 } } : x)) })
    render(<AdmCyclesPage />)
    expect(await screen.findByText(/charter.docx/)).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('ac.tpl.upload EA roadmap update'), { target: { files: [new File(['x'], 'r.pptx')] } })
    expect(await screen.findByText(/r.pptx/)).toBeInTheDocument()
    expect(fetch.mock.calls.find(c => c[1]?.method === 'POST')![1].body).toBeInstanceOf(FormData)
  })
})

describe('ADM cycles strings', () => {
  it('has EN and Arabic text for every key used and every dynamic family', () => {
    const dir = path.join(__dirname, '..', 'admcycles')
    const files = [path.join(__dirname, '..', 'AdmCyclesPage.tsx'), ...fs.readdirSync(dir).filter(f => f.endsWith('.tsx')).map(f => path.join(dir, f))]
    const used = new Set<string>()
    for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/t\('((?:ac|nav)\.[\w.]+)'\)/g)) used.add(m[1])
    const fields = new Set<string>()
    for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/key: '(\w+)'/g)) fields.add(`ac.f.${m[1]}`)
    for (const f of files) for (const m of fs.readFileSync(f, 'utf8').matchAll(/\(\['([\w', ]+)'\] as const\)\.map\(k =>/g)) m[1].split(/', '/).forEach(k => fields.add(`ac.f.${k}`))
    const missing = [...used, ...fields, ...AC_DYNAMIC_KEYS].filter(k => !AC_TRANSLATIONS[k] || !AC_TRANSLATIONS[k].EN || !/[\u0600-\u06FF]/.test(AC_TRANSLATIONS[k].AR))
    expect(missing).toEqual([])
  })
})
