import * as fs from 'fs'
import * as path from 'path'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AdmCyclesPage from '../AdmCyclesPage'
import { AC_DYNAMIC_KEYS, AC_TRANSLATIONS } from '../admcycles/admCyclesStrings'
import { deliverableCoverage, stageRows } from '../admcycles/Overview'
import { currentAndHistory } from '../admcycles/CycleTabs'
import { tabHasContent, tabInCycle } from '../admcycles/Workspace'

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

  it('shows a completed cycle read-only: reopen instead of start, text instead of inputs, stages outside the cycle hidden', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const done = cycle({ status: 'COMPLETED', completedAt: '2026-06-30T00:00:00Z', content: { ...cycle().content, charter: { ...charter, overview: 'Automate internal procedures' } } })
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(done), 'GET /adm-cycles/c1/deliverables': () => ok([]), 'GET /adm-cycles/c1/service-requests': () => ok([]),
      'POST /adm-cycles/c1/status': () => ok({ ...done, status: 'IN_PROGRESS' }) })
    const confirm = jest.spyOn(window, 'confirm').mockReturnValue(true)
    render(<AdmCyclesPage />)
    expect(await screen.findByText('ac.move.reopen')).toBeInTheDocument()
    expect(screen.queryByText('ac.move.IN_PROGRESS')).not.toBeInTheDocument()
    expect(screen.queryByText('ac.ov.edit')).not.toBeInTheDocument()
    // stages 3, 5 and 7 are not in this cycle and hold nothing
    expect(screen.queryByText('ac.ws.future')).not.toBeInTheDocument()
    expect(screen.queryByText('ac.ws.gaps')).not.toBeInTheDocument()
    expect(screen.getByText('ac.ws.initiatives')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.ws.charter'))
    expect(await screen.findByText('Automate internal procedures')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByText('ac.save')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.ws.initiatives'))
    expect((await screen.findAllByText('AIOps')).length).toBeGreaterThan(1)
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.move.reopen'))
    expect(confirm).toHaveBeenCalled()
    await waitFor(() => expect(JSON.parse(fetch.mock.calls.find(c => c[0].endsWith('/status'))![1].body)).toEqual({ status: 'IN_PROGRESS' }))
    confirm.mockRestore()
  })

  it('opens on a summary: tiles, stages, goal chain and the top initiative, with the card form behind Edit details', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const file = { id: 'f1', kind: 'CHARTER', domain: null, version: 1, fileName: 'charter.docx', size: 1, format: 'DOCX', generatedAt: '2026-01-10T00:00:00Z', generatedBy: null, origin: 'ORIGINAL', issuedAt: '2026-01-10T00:00:00Z', note: null }
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'GET /adm-cycles/c1/deliverables': () => ok([file]), 'GET /adm-cycles/c1/service-requests': () => ok([]),
      'PUT /adm-cycles/c1': (init: any) => ok({ ...cycle(), ...JSON.parse(init.body) }) })
    render(<AdmCyclesPage />)
    expect(await screen.findByText('ac.ov.stages')).toBeInTheDocument()
    expect(await screen.findByText('1/6')).toBeInTheDocument() // charter, domain (1 domain), gaps, roadmap, cycle document, completion report
    expect(screen.getAllByText('ac.ov.state.OUTSIDE')).toHaveLength(4) // stages 3, 4, 5, 7
    expect(screen.getByText('#1')).toBeInTheDocument()
    expect(screen.getByText(/ac.priority.HIGH · 87\/100/)).toBeInTheDocument()
    expect(screen.getByText('SO9')).toBeInTheDocument()
    expect(screen.queryByLabelText('ac.f.name')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.ov.edit'))
    fireEvent.change(screen.getByLabelText('ac.f.code'), { target: { value: '2026-02' } })
    fireEvent.click(screen.getByText('ac.save'))
    await waitFor(() => expect(fetch.mock.calls.some(c => c[1]?.method === 'PUT')).toBe(true))
    expect(JSON.parse(fetch.mock.calls.find(c => c[1]?.method === 'PUT')![1].body)).toMatchObject({ code: '2026-02', domains: ['DATA'] })
    await waitFor(() => expect(screen.queryByLabelText('ac.f.name')).not.toBeInTheDocument())
  })

  it('shows each deliverable\'s current version with the rest under history, and generating becomes a draft once an original exists', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const gen = { id: 'g1', kind: 'CHARTER', domain: null, version: 2, fileName: 'generated_v2.docx', size: 1, format: 'DOCX', generatedAt: '2026-12-16T09:30:00Z', generatedBy: 'HRDF Admin', origin: 'GENERATED', issuedAt: null, note: null }
    const orig = { ...gen, id: 'o1', version: 1, fileName: 'Charter_issued.docx', origin: 'ORIGINAL', issuedAt: '2026-07-05T00:00:00Z', generatedBy: null, note: 'Approved by the committee' }
    const dom = { ...orig, id: 'd1', kind: 'DOMAIN', domain: 'DATA', fileName: 'Data_Current_Target.pptx', format: 'PPTX' }
    api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle()), 'GET /adm-cycles/c1/deliverables': () => ok([gen, orig, dom]) })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.deliverables'))
    const current = await screen.findByText('Charter_issued.docx')
    expect(current.closest('.ac-current')).not.toBeNull()
    expect(screen.getByText('generated_v2.docx').closest('details')).not.toBeNull()
    expect(screen.getByText('ac.history (1)')).toBeInTheDocument()
    expect(screen.getByText('Data_Current_Target.pptx').closest('.ac-domain-file')!.textContent).toMatch('ac.domain.DATA')
    const charterCard = current.closest('section')!
    expect(charterCard.textContent).toMatch('ac.generate_draft')
    expect(screen.getAllByText('ac.generate').length).toBeGreaterThan(0) // deliverables with no original yet
  })
})

describe('ADM cycles overview rules', () => {
  const c = (over: any = {}) => ({ stages: ['2', '4', '6'], status: 'IN_PROGRESS', content: { charter: { ...charter, timeline: [{ stage: '2', start: '2026-01', end: '2026-03' }, { stage: '4', start: '2026-04', end: '2026-06' }] } }, ...over }) as any
  it('places each stage: outside the cycle, done, current or upcoming', () => {
    const r = stageRows(c(), '2026-05-10')
    expect(r.map(x => x.state)).toEqual(['DONE', 'DONE', 'OUTSIDE', 'CURRENT', 'OUTSIDE', 'UPCOMING', 'OUTSIDE'])
    expect(stageRows(c({ status: 'COMPLETED' })).filter(x => x.state === 'DONE')).toHaveLength(4)
    expect(stageRows(c({ status: 'DRAFT' }))[0].state).toBe('CURRENT')
  })
  it('counts deliverables issued, one domain document per domain in scope', () => {
    const f = (kind: string, domain: string | null) => ({ kind, domain }) as any
    expect(deliverableCoverage({ domains: ['DATA', 'SECURITY'] } as any, [f('CHARTER', null), f('CHARTER', null), f('DOMAIN', 'DATA'), f('SUPPORTING', null)])).toEqual({ issued: 2, needed: 7 })
  })
  it('takes the latest original as the current version, else the latest generated one', () => {
    const f = (id: string, origin: string, at: string, version = 1) => ({ id, origin, version, generatedAt: at, issuedAt: origin === 'ORIGINAL' ? at : null }) as any
    expect(currentAndHistory([f('g', 'GENERATED', '2026-12-01'), f('o', 'ORIGINAL', '2026-06-01')]).current.id).toBe('o')
    expect(currentAndHistory([f('g1', 'GENERATED', '2026-11-01'), f('g2', 'GENERATED', '2026-12-01', 2)]).current.id).toBe('g2')
    expect(currentAndHistory([]).current).toBeNull()
  })
  it('shows a stage tab when the stage is in the cycle or holds content', () => {
    const content = { ...cycle().content, trends: [{ axis: 'AI', finding: 'x', source: '' }] }
    expect(tabInCycle('future', ['2'])).toBe(false)
    expect(tabHasContent('future', content as any)).toBe(true)
    expect(tabHasContent('gaps', content as any)).toBe(false)
    expect(tabInCycle('charter', [])).toBe(true)
    expect(tabInCycle('overview', [])).toBe(true)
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
