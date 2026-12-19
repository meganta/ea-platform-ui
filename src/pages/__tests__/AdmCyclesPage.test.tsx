import * as fs from 'fs'
import * as path from 'path'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import AdmCyclesPage from '../AdmCyclesPage'
import { AC_DYNAMIC_KEYS, AC_TRANSLATIONS } from '../admcycles/admCyclesStrings'
import { deliverableCoverage, stageRows } from '../admcycles/Overview'
import { currentAndHistory } from '../admcycles/CycleTabs'
import { tabHasContent, tabInCycle } from '../admcycles/Workspace'
import { allYears, filterCycles, gapMatrix, moduleTotals, shade, timelineLayout } from '../admcycles/cyclesModel'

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
  it('lists cycles with their status, domain, period and numbers, and filters them', async () => {
    const f = (over: any = {}) => ({ start: '2026-01-01', end: '2026-06-30', initiatives: { total: 4, approved: 2, rejected: 1, high: 1, topScore: 81 }, gaps: { total: 7, byCategory: { IMPROVE_EXISTING: 2, PLANNED_IN_DT_ROADMAP: 1, NEW_INITIATIVE: 4 }, byDomain: { DATA: 7 } }, maturity: [{ domain: 'DATA', components: 3, assessed: 3, current: 2.3, target: 3.7 }], deliverables: { issued: 5, needed: 6 }, ...over })
    api({ ...base, 'GET /adm-cycles': () => ok([
      { ...cycle(), status: 'COMPLETED', deliverables: 3, lastGenerated: null, facts: f() },
      { ...cycle(), id: 'c2', code: '2024-H1', name: 'Automate internal procedures and branch services', deliverables: 0, lastGenerated: null, facts: f({ start: '2024-01-01', end: '2024-05-30' }) },
    ]) })
    render(<AdmCyclesPage />)
    expect(await screen.findByText(cycle().name)).toBeInTheDocument()
    expect(screen.getAllByText('ac.status.COMPLETED').some(x => x.tagName === 'SPAN')).toBe(true)
    expect(screen.getAllByText('ac.domain.DATA').length).toBe(2)
    expect(screen.getByText('2026-01-01 – 2026-06-30')).toBeInTheDocument()
    expect(screen.getAllByText('5/6').length).toBe(2)
    fireEvent.change(screen.getByLabelText('ac.list.year'), { target: { value: '2024' } })
    expect(screen.queryByText(cycle().name)).not.toBeInTheDocument()
    expect(screen.getByText('1 / 2 ac.list.count')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.list.clear'))
    fireEvent.change(screen.getByLabelText('ac.list.status'), { target: { value: 'COMPLETED' } })
    fireEvent.change(screen.getByLabelText('ac.list.search'), { target: { value: 'automate' } })
    expect(screen.getByText('ac.list.none')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.list.clear'))
    fireEvent.click(screen.getByText('ac.list.view_timeline'))
    fireEvent.click(screen.getByLabelText(/^2024-H1 Automate internal procedures/))
    expect(mockSetParams).toHaveBeenCalledWith({ cycle: 'c2' })
  })

  it('shows the module dashboard: totals, timeline, maturity across cycles and gap closure', async () => {
    mockParams = new URLSearchParams({ tab: 'dashboard' })
    const facts = (cur: number) => ({ start: '2025-01-01', end: '2025-06-30', initiatives: { total: 3, approved: 2, rejected: 0, high: 1, topScore: 80 }, gaps: { total: 2, byCategory: { IMPROVE_EXISTING: 1, PLANNED_IN_DT_ROADMAP: 0, NEW_INITIATIVE: 1 }, byDomain: { DATA: 2 } }, maturity: [{ domain: 'DATA', components: 2, assessed: 2, current: cur, target: 4 }], deliverables: { issued: 6, needed: 6 } })
    api({ ...base, 'GET /adm-cycles': () => ok([
      { ...cycle(), status: 'COMPLETED', deliverables: 6, lastGenerated: null, facts: facts(2.5) },
      { ...cycle(), id: 'c2', code: '2026-H1', status: 'COMPLETED', deliverables: 6, lastGenerated: null, facts: { ...facts(3.5), start: '2026-01-01', end: '2026-06-30' } },
    ]) })
    render(<AdmCyclesPage />)
    expect(await screen.findByText('ac.dash.timeline')).toBeInTheDocument()
    expect(screen.getByText('12/12')).toBeInTheDocument()
    expect(screen.getByText('2.5')).toBeInTheDocument()
    expect(screen.getByText('3.5')).toBeInTheDocument()
    expect(screen.getByText(/ac.gapcat.NEW_INITIATIVE/).textContent).toMatch('2')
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

  it('ranks initiatives in a table that opens each one, and folds the method away', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const two = cycle({ content: { ...cycle().content, initiatives: [...cycle().content.initiatives, { ...cycle().content.initiatives[0], code: 'I02', name: 'Data lake' }] },
      priority: [{ total: 87, band: 'HIGH', rank: 1, mandatory: false, scored: 6 }, { total: 66, band: 'MEDIUM', rank: 2, mandatory: false, scored: 6 }] })
    api({ ...base, 'GET /adm-cycles/c1': () => ok(two) })
    window.HTMLElement.prototype.scrollIntoView = jest.fn()
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.initiatives'))
    expect(await screen.findByText('ac.init.ranked')).toBeInTheDocument()
    expect(screen.getByText('ac.sec.method').closest('details')).not.toBeNull()
    const rows = screen.getAllByRole('row').slice(1)
    expect(rows[0].textContent).toMatch('#1')
    expect(rows[1].textContent).toMatch('Data lake')
    fireEvent.click(screen.getAllByText('Data lake')[0])
    await waitFor(() => expect(screen.getAllByLabelText('ac.f.name').some((x: any) => x.value === 'Data lake')).toBe(true))
  })

  it('reads a domain as a summary strip and a maturity table, and gaps grouped by how they close', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const gaps = [{ domain: 'DATA', gap: 'No data catalogue', category: 'NEW_INITIATIVE', solution: 'Adopt a catalogue', impact: '', initiative: 'AIOps' }, { domain: 'DATA', gap: 'Manual quality checks', category: 'IMPROVE_EXISTING', solution: '', impact: '', initiative: '' }]
    const done = cycle({ status: 'COMPLETED', stages: ['1', '2', '5', '6'], content: { ...cycle().content, gaps } })
    api({ ...base, 'GET /adm-cycles/c1': () => ok(done), 'GET /adm-cycles/c1/deliverables': () => ok([]), 'GET /adm-cycles/c1/service-requests': () => ok([]) })
    window.HTMLElement.prototype.scrollIntoView = jest.fn()
    render(<AdmCyclesPage />)
    expect(await screen.findByText('ac.ov.maturity')).toBeInTheDocument()
    fireEvent.click(screen.getAllByText('ac.domain.DATA').find(x => x.tagName === 'BUTTON')!)
    expect(await screen.findByText('ac.dom.avg_maturity')).toBeInTheDocument()
    expect(screen.getAllByText('3 → 4').length).toBeGreaterThan(0)
    expect(screen.getByText('ac.dom.maturity_col')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.ws.gaps'))
    expect(await screen.findByText('ac.ov.gapmap')).toBeInTheDocument()
    expect(screen.getByText('ac.gapcat.NEW_INITIATIVE')).toBeInTheDocument()
    expect(screen.getByText('No data catalogue')).toBeInTheDocument()
    fireEvent.click(screen.getByText('AIOps'))
    expect(await screen.findByText('ac.init.ranked')).toBeInTheDocument()
  })

  it('checks a domain against ArchMind (read-only) and applies only the chosen changes to the cycle', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const row = (id: string, over: any) => ({ id, domain: 'DATA', componentIndex: 0, component: 'Storage', element: { architectureId: 'ra', architectureName: 'Data RA', stableKey: 'k', name: 'Storage', nameAr: null }, status: 'GAP', implementedBy: [], recorded: 3, proposed: 0, outcome: 'LOWERED', change: true, ...over })
    const state = { cycleId: 'c1', status: 'IN_PROGRESS', checkedAt: '2026-12-19T10:00:00Z', domains: [{ domain: 'DATA', architectures: [{ id: 'ra', name: 'Data RA', version: '1.0' }], health: { level: 4, label: 'Managed', score: 71, completeness: 70.9, referenceCoverage: null }, notes: [],
      counts: { elements: 3, implemented: 1, notImplemented: 1, unverified: 1, notApplicable: 0 }, contradictions: 1, changes: 2, lastCheck: null,
      rows: [row('DATA|c0', {}), row('DATA|eKey', { componentIndex: null, component: 'Data Lake', status: 'ALIGNED', implementedBy: ['Hadoop'], recorded: null, proposed: null, outcome: 'ADDED', preselect: false })] }] }
    const fetch = api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle({ status: 'IN_PROGRESS' })), 'GET /adm-cycles/c1/current-state': () => ok(state),
      'POST /adm-cycles/c1/current-state/apply': () => ok({ applied: 1, check: state }) })
    jest.spyOn(window, 'confirm').mockReturnValue(true)
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.domains'))
    expect(await screen.findByText('ac.cs.read_only')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.cs.check'))
    expect(await screen.findByText('ac.cs.outcome.LOWERED')).toBeInTheDocument()
    expect(screen.getByText('3 → 0')).toBeInTheDocument()
    expect(screen.getByText('Hadoop')).toBeInTheDocument()
    expect(fetch.mock.calls.filter(c => c[1]?.method === 'POST' || c[1]?.method === 'PUT')).toHaveLength(0) // checking writes nothing
    expect(screen.getByLabelText('ac.cs.col.apply Data Lake')).not.toBeChecked() // nothing implements it yet: offered, not preselected
    await waitFor(() => expect(screen.getByLabelText('ac.cs.col.apply Storage')).toBeChecked())
    fireEvent.click(screen.getByText('ac.cs.apply'))
    await waitFor(() => expect(fetch.mock.calls.some(c => c[0].endsWith('/current-state/apply'))).toBe(true))
    expect(JSON.parse(fetch.mock.calls.find(c => c[0].endsWith('/current-state/apply'))![1].body)).toEqual({ rows: ['DATA|c0'] })
    expect(await screen.findByText('ac.cs.applied')).toBeInTheDocument()
  })

  it('shows the check of a completed cycle without apply controls when the reader is not an administrator', async () => {
    mockParams = new URLSearchParams({ cycle: 'c1' })
    const state = { cycleId: 'c1', status: 'COMPLETED', checkedAt: '2026-12-19T10:00:00Z', domains: [{ domain: 'DATA', architectures: [], health: null, notes: [], counts: { elements: 0, implemented: 0, notImplemented: 0, unverified: 0, notApplicable: 0 }, contradictions: 0, changes: 0, rows: [], lastCheck: null }] }
    api({ ...base, 'GET /adm-cycles/c1': () => ok(cycle({ status: 'COMPLETED' })), 'GET /adm-cycles/c1/current-state': () => ok(state), 'GET /adm-cycles/c1/deliverables': () => ok([]), 'GET /adm-cycles/c1/service-requests': () => ok([]) })
    render(<AdmCyclesPage />)
    fireEvent.click(await screen.findByText('ac.ws.domains'))
    fireEvent.click(await screen.findByText('ac.cs.check'))
    expect(await screen.findByText('ac.cs.no_reference')).toBeInTheDocument()
    expect(screen.queryByText('ac.cs.apply')).not.toBeInTheDocument()
  })
})

describe('ADM cycles list and chart rules', () => {
  const s = (id: string, start: string, end: string | null, over: any = {}) => ({ ...cycle(), id, code: id, facts: { start, end, initiatives: { total: 2, approved: 1, rejected: 0, high: 0, topScore: null }, gaps: { total: 1, byCategory: { IMPROVE_EXISTING: 1, PLANNED_IN_DT_ROADMAP: 0, NEW_INITIATIVE: 0 }, byDomain: {} }, maturity: [], deliverables: { issued: 1, needed: 6 } }, ...over }) as any
  it('filters by text, year touched and status, and lists years newest first', () => {
    const list = [s('a', '2024-07-01', '2025-01-31'), s('b', '2026-01-01', null, { status: 'IN_PROGRESS', name: 'Data platform' })]
    expect(filterCycles(list, { q: '', year: '2025', status: '' }).map(c => c.id)).toEqual(['a'])
    expect(filterCycles(list, { q: 'platform', year: '', status: 'IN_PROGRESS' }).map(c => c.id)).toEqual(['b'])
    expect(allYears(list)).toEqual([2026, 2025, 2024])
  })
  it('lays cycles out on whole years, open ones to today', () => {
    const l = timelineLayout([s('a', '2024-01-01', '2024-07-01'), s('b', '2025-01-01', null)], '2025-07-02')
    expect(l.years).toEqual([2024, 2025])
    expect(l.bars[0].startPct).toBe(0)
    expect(Math.round(l.bars[0].widthPct)).toBe(25)
    expect(l.bars[1].open).toBe(true)
    expect(Math.round(l.todayPct!)).toBe(75)
  })
  it('sums the module and builds the gap matrix', () => {
    expect(moduleTotals([s('a', '2024-01-01', '2024-06-30', { status: 'COMPLETED' }), s('b', '2025-01-01', null, { status: 'IN_PROGRESS' })])).toMatchObject({ cycles: 2, completed: 1, running: 1, initiatives: 4, approved: 2, gaps: 2, issued: 2, needed: 12 })
    const g = gapMatrix([{ domain: 'DATA', category: 'NEW_INITIATIVE' }, { domain: 'DATA', category: 'NEW_INITIATIVE' }, { domain: 'SECURITY', category: 'IMPROVE_EXISTING' }], ['DATA'])
    expect(g.rows).toEqual(['DATA', 'SECURITY'])
    expect(g.count('DATA', 'NEW_INITIATIVE')).toBe(2)
    expect(g.max).toBe(2)
    expect(shade(null, 5)).toBe(0)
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
