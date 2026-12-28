import * as fs from 'fs'
import * as path from 'path'
import { render, screen, waitFor, fireEvent, act } from '@testing-library/react'
import OutputsPortfolio from '../OutputsPortfolio'
import EaDeliverablesPage from '../../EaDeliverablesPage'
import { DELIVERABLES_TRANSLATIONS } from '../deliverablesStrings'
import { ASSESSMENT_STATUSES, LIMITATIONS, OUTPUT_KINDS, OUTPUT_STATES, SECTION_BASES, SECTION_STATUSES, VERSION_STATUSES } from '../outputsStrings'

let mockRole = 'ARCHITECT'
jest.mock('../../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: false }) }))
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { role: mockRole } }) }))
jest.mock('../../../components/HelpTip', () => () => <span>?</span>)
jest.mock('../../../lib/api', () => ({ API_BASE: 'http://api', getToken: () => 'tok' }))

const completeness = { overall: 78, content: 70, structure: 100, covered: 7, total: 9 }
const portfolio = {
  summary: { byKind: { DOCUMENT: { total: 14, approved: 1, notStarted: 12 }, PLAN: { total: 4, approved: 0, notStarted: 4 }, REPORT: { total: 10, approved: 0, notStarted: 10 } }, total: 28, approved: 1, notStarted: 16, inProgress: 1, averageCompleteness: 78 },
  outputs: [
    { code: 'DGA-12', no: 12, ar: 'وثيقة مبادئ البنية المؤسسية', en: 'EA principles', approval: 'EA_COMMITTEE', approvalLabel: { ar: 'لجنة', en: 'EA governance committee' }, partialSource: false, sectionCount: 5, sources: [], versionCount: 0, state: 'NOT_STARTED', latest: null, approvedVersion: null, gaps: [{ key: 'DOCUMENT', kind: 'DOCUMENT', ar: 'لم تُرفع', en: 'Not uploaded', closeAr: 'x', closeEn: 'y' }] },
    { code: 'DGA-R03', kind: 'REPORT', no: 3, ar: 'تقرير الامتثال', en: 'SLA compliance report', approval: 'NOT_SPECIFIED', approvalLabel: { ar: 'لم تحدد', en: 'Not specified by the DGA' }, partialSource: false, sectionCount: 8, sources: [], versionCount: 0, state: 'NOT_STARTED', latest: null, approvedVersion: null, gaps: [] },
    { code: 'DGA-R08', kind: 'REPORT', annual: true, no: 8, ar: 'تقرير إنجاز', en: 'Directions achievement report', approval: 'NOT_SPECIFIED', approvalLabel: { ar: 'لم تحدد', en: 'Not specified by the DGA' }, partialSource: false, sectionCount: 11, sources: [], versionCount: 0, state: 'NOT_STARTED', latest: null, approvedVersion: null, gaps: [] },
    { code: 'DGA-13', no: 13, ar: 'وثيقة النموذج العام', en: 'EA meta model', approval: 'EA_COMMITTEE', approvalLabel: { ar: 'لجنة', en: 'EA governance committee' }, partialSource: false, sectionCount: 9, sources: [], versionCount: 1, state: 'IN_PROGRESS', latest: { id: 'v1', version: '5.1', status: 'DRAFT', issuedAt: null, createdAt: '2026-12-17', fileName: 'model.pptx', assessmentStatus: 'DONE', completeness }, approvedVersion: null, gaps: [{ key: 'LEVELS', kind: 'SECTION', ar: 'a', en: 'Levels: missing', closeAr: 'b', closeEn: 'Complete it', route: '/meta-model' }, { key: 'APPROVAL', kind: 'APPROVAL', ar: 'c', en: 'Not approved', closeAr: 'd', closeEn: 'Attach minutes' }] },
  ],
}
const version = {
  id: 'v1', outputCode: 'DGA-13', version: '5.1', title: null, status: 'DRAFT', issuedAt: null, notes: 'Merged blocks', fileName: 'model.pptx', size: 10, pageCount: 99,
  approvedAt: null, approvedBy: null, approvalNote: null, approvalFileName: null, hasApprovalFile: false, assessmentStatus: 'DONE', assessmentError: null, assessedAt: '2026-12-17',
  sections: [
    { key: 'BLOCKS', status: 'COVERED', pages: [5, 6], quote: 'وحدات البناء', note: null, basis: 'AI' },
    { key: 'LEVELS', status: 'MISSING', pages: [], quote: null, note: null, basis: 'AI' },
  ],
  limitations: ['UNVERIFIED_SECTIONS'], completeness, createdAt: '2026-12-17T10:00:00Z',
}
const detail = {
  output: { code: 'DGA-13', no: 13, ar: 'وثيقة النموذج العام', en: 'EA meta model', approval: 'EA_COMMITTEE', approvalLabel: { ar: 'لجنة', en: 'EA governance committee' }, sources: [{ route: '/meta-model', ar: 'النموذج', en: 'Meta Model' }],
    sections: [{ key: 'BLOCKS', ar: 'وحدات', en: 'Building blocks' }, { key: 'LEVELS', ar: 'مستويات', en: 'Component levels' }] },
  versions: [version],
  gaps: portfolio.outputs.find(o => o.code === 'DGA-13')!.gaps,
}

const ok = (body: any) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), headers: { get: () => null } })
const bad = (body: any) => Promise.resolve({ ok: false, status: 400, json: () => Promise.resolve(body), headers: { get: () => null } })

function route(handlers: Record<string, (init?: any) => any>) {
  const keys = Object.keys(handlers).sort((a, b) => b.length - a.length)
  return jest.fn((url: string, init?: any) => {
    const k = keys.find(key => url.endsWith(key) || url.includes(`${key}?`))
    return k ? handlers[k](init) : ok({})
  })
}

beforeEach(() => { mockRole = 'ARCHITECT' })

describe('OutputsPortfolio', () => {
  it('shows the preparation plan from EA Planning in the list and on the output', async () => {
    const planned = { ...portfolio, summary: { ...portfolio.summary, planned: 1, planOverdue: 1 },
      outputs: portfolio.outputs.map(o => o.code === 'DGA-13' ? { ...o, plan: { activities: 1, open: 1, done: 0, overdue: 1, due: '2027-01-16', owners: ['Ezz'] } } : o) }
    const act = { planId: 'p1', planName: 'Certificate plan', planNameAr: 'خطة الشهادة', planStatus: 'ACTIVE', activityId: 'T03', name: 'Update the meta model document', owner: 'Ezz', reviewer: 'Rawabi', start: '2027-01-03', end: '2027-01-16', status: 'PLANNED', overdue: true }
    global.fetch = route({ '/ea-deliverables/outputs': () => ok(planned), '/ea-deliverables/outputs/DGA-13': () => ok({ ...detail, plan: [act] }) }) as any
    const { unmount } = render(<OutputsPortfolio />)
    await waitFor(() => expect(screen.getByTestId('output-DGA-13')).toHaveTextContent('Ezz'))
    expect(screen.getByTestId('output-DGA-13')).toHaveTextContent('dout.plan.overdue')
    expect(screen.getByTestId('output-DGA-12')).toHaveTextContent('dout.plan.none')
    expect(screen.getByTestId('plan-line')).toBeInTheDocument()
    unmount()
    render(<OutputsPortfolio initialCode="DGA-13" />)
    await waitFor(() => expect(screen.getByTestId('plan-activity')).toBeInTheDocument())
    const row = screen.getByTestId('plan-activity')
    expect(row).toHaveTextContent('Update the meta model document')
    expect(row).toHaveTextContent('Rawabi')
    expect(row).toHaveTextContent('2027-01-03 → 2027-01-16')
    expect(screen.getByText('Certificate plan').closest('a')).toHaveAttribute('href', '/ea-planning?plan=p1')
  })

  it('says when no plan activity prepares an output', async () => {
    global.fetch = route({ '/ea-deliverables/outputs/DGA-13': () => ok(detail) }) as any
    render(<OutputsPortfolio initialCode="DGA-13" />)
    await waitFor(() => expect(screen.getByText('dout.plan.empty')).toBeInTheDocument())
  })

  it('lists the required documents with approval level, state, completeness and gaps', async () => {
    global.fetch = route({ '/ea-deliverables/outputs': () => ok(portfolio) }) as any
    render(<OutputsPortfolio />)
    await waitFor(() => expect(screen.getByText('EA meta model')).toBeInTheDocument())
    const row = screen.getByTestId('output-DGA-13')
    expect(row).toHaveTextContent('EA governance committee')
    expect(row).toHaveTextContent('dout.state.IN_PROGRESS')
    expect(row).toHaveTextContent('78%')
    expect(row).toHaveTextContent('dout.gaps_n')
    expect(screen.getByTestId('output-DGA-12')).toHaveTextContent('dout.state.NOT_STARTED')
    expect(screen.getByText('dout.tile.total').previousSibling).toHaveTextContent('28')
    expect(screen.getByTestId('group-REPORT')).toContainElement(screen.getByTestId('output-DGA-R03'))
    expect(screen.getByTestId('group-DOCUMENT')).toContainElement(screen.getByTestId('output-DGA-13'))
    expect(screen.queryByTestId('group-PLAN')).toBeNull()
    expect(screen.getByTestId('output-DGA-R08')).toHaveTextContent('dout.annual')
  })

  it('opens a document: gaps with how to close, sections with pages and evidence, versions', async () => {
    global.fetch = route({ '/ea-deliverables/outputs': () => ok(portfolio), '/ea-deliverables/outputs/DGA-13': () => ok(detail) }) as any
    render(<OutputsPortfolio initialCode="DGA-13" />)
    await waitFor(() => expect(screen.getByTestId('version-5.1')).toBeInTheDocument())
    expect(screen.getByText('Levels: missing')).toBeInTheDocument()
    expect(screen.getByText(/Complete it/)).toBeInTheDocument()
    expect(screen.getByTestId('section-BLOCKS')).toHaveTextContent('5, 6')
    expect(screen.getByTestId('section-BLOCKS')).toHaveTextContent('وحدات البناء')
    expect(screen.getByTestId('section-LEVELS')).toHaveTextContent('dout.status.MISSING')
    expect(screen.getByText('dout.limit.UNVERIFIED_SECTIONS')).toBeInTheDocument()
    expect(screen.getByText('dout.upload_title')).toBeInTheDocument()
  })

  it('a section decision needs a reason and is sent with it', async () => {
    const fetchMock = route({ '/ea-deliverables/outputs/DGA-13': () => ok(detail), '/versions/v1/sections/LEVELS': () => ok(version) })
    global.fetch = fetchMock as any
    render(<OutputsPortfolio initialCode="DGA-13" />)
    await waitFor(() => expect(screen.getByTestId('section-LEVELS')).toBeInTheDocument())
    const row = screen.getByTestId('section-LEVELS')
    fireEvent.click(row.querySelector('button')!)
    fireEvent.change(screen.getByLabelText('dout.col.status'), { target: { value: 'COVERED' } })
    fireEvent.click(screen.getByText('dout.save'))
    expect(screen.getByText('dout.reason_required')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('dout.reason'), { target: { value: 'Slide 20' } })
    await act(async () => { fireEvent.click(screen.getByText('dout.save')) })
    const call = fetchMock.mock.calls.find(c => String(c[0]).endsWith('/sections/LEVELS'))! as any
    expect(call[1].method).toBe('PUT')
    expect(JSON.parse(call[1].body)).toEqual({ status: 'COVERED', note: 'Slide 20' })
  })

  it('uploads a new version as multipart with its number', async () => {
    const fetchMock = route({ '/ea-deliverables/outputs/DGA-13': () => ok(detail), '/ea-deliverables/outputs/DGA-13/versions': () => ok({ ...version, version: '5.2', assessmentStatus: 'RUNNING' }) })
    global.fetch = fetchMock as any
    render(<OutputsPortfolio initialCode="DGA-13" />)
    await waitFor(() => expect(screen.getByLabelText('dout.f.file')).toBeInTheDocument())
    const button = screen.getByText('dout.f.upload') as HTMLButtonElement
    expect(button).toBeDisabled()
    fireEvent.change(screen.getByLabelText('dout.f.file'), { target: { files: [new File(['x'], 'model.pptx')] } })
    fireEvent.change(screen.getByLabelText('dout.f.version'), { target: { value: '5.2' } })
    await act(async () => { fireEvent.click(button) })
    const call = fetchMock.mock.calls.find(c => String(c[0]).endsWith('/DGA-13/versions'))! as any
    expect(call[1].body).toBeInstanceOf(FormData)
    expect((call[1].body as FormData).get('version')).toBe('5.2')
  })

  it('asks for confirmation when the minutes do not name the document, then sends it', async () => {
    let calls = 0
    const fetchMock = route({
      '/ea-deliverables/outputs/DGA-13': () => ok(detail),
      '/versions/v1/approval': () => (++calls === 1 ? bad({ code: 'MINUTES_DO_NOT_NAME_DOCUMENT', message: 'no' }) : ok({ ...version, status: 'APPROVED' })),
    })
    global.fetch = fetchMock as any
    render(<OutputsPortfolio initialCode="DGA-13" />)
    await waitFor(() => expect(screen.getByText('dout.v.approve')).toBeInTheDocument())
    fireEvent.click(screen.getByText('dout.v.approve'))
    fireEvent.change(screen.getByLabelText('dout.a.file'), { target: { files: [new File(['m'], 'minutes.pdf')] } })
    await act(async () => { fireEvent.click(screen.getByText('dout.a.submit', { selector: 'button' })) })
    await waitFor(() => expect(screen.getByText('dout.a.not_named')).toBeInTheDocument())
    const submit = screen.getByText('dout.a.submit', { selector: 'button' }) as HTMLButtonElement
    expect(submit).toBeDisabled()
    fireEvent.click(screen.getByLabelText('dout.a.confirm'))
    await act(async () => { fireEvent.click(submit) })
    const last = fetchMock.mock.calls.filter(c => String(c[0]).endsWith('/versions/v1/approval')).pop()! as any
    expect((last[1].body as FormData).get('confirmNamed')).toBe('true')
  })

  it('a reader without write access sees no upload, approval or decision controls', async () => {
    mockRole = 'REVIEWER'
    global.fetch = route({ '/ea-deliverables/outputs/DGA-13': () => ok(detail) }) as any
    render(<OutputsPortfolio initialCode="DGA-13" />)
    await waitFor(() => expect(screen.getByTestId('version-5.1')).toBeInTheDocument())
    expect(screen.queryByText('dout.upload_title')).toBeNull()
    expect(screen.queryByText('dout.v.approve')).toBeNull()
    expect(screen.queryByText('dout.set_status')).toBeNull()
    expect(screen.getByText('dout.v.download')).toBeInTheDocument()
  })

  it('the page opens on the required outputs and switches to preparing from records', async () => {
    global.fetch = route({ '/ea-deliverables/outputs': () => ok(portfolio), '/ea-deliverables': () => ok({ deliverables: [], options: { policyOwners: [], views: [], architectures: [] } }) }) as any
    render(<EaDeliverablesPage />)
    await waitFor(() => expect(screen.getByText('EA meta model')).toBeInTheDocument())
    fireEvent.click(screen.getByText('dout.tab.prepare'))
    await waitFor(() => expect(screen.getByText('deliv.title')).toBeInTheDocument())
  })
})

describe('outputs strings', () => {
  const has = (k: string) => { const v = DELIVERABLES_TRANSLATIONS[k]; return !!v && !!v.EN.trim() && /[؀-ۿ]/.test(v.AR) }
  it('every static key the screens use has EN and Arabic', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../OutputsPortfolio.tsx'), 'utf8') + fs.readFileSync(path.resolve(__dirname, '../../EaDeliverablesPage.tsx'), 'utf8')
    const keys = Array.from(new Set(Array.from(src.matchAll(/['"`](dout\.[a-z_.]*)['"`]/g)).map(m => m[1]))).filter(k => !k.endsWith('.'))
    expect(keys.length).toBeGreaterThan(40)
    expect(keys.filter(k => !has(k))).toEqual([])
  })
  it('every dynamic family has EN and Arabic', () => {
    const keys = [
      ...OUTPUT_STATES.map(s => `dout.state.${s}`), ...SECTION_STATUSES.map(s => `dout.status.${s}`), ...SECTION_BASES.map(s => `dout.basis.${s}`),
      ...ASSESSMENT_STATUSES.map(s => `dout.assess.${s}`), ...LIMITATIONS.map(s => `dout.limit.${s}`), ...VERSION_STATUSES.map(s => `dout.v.status.${s}`),
      ...OUTPUT_KINDS.flatMap(k => [`dout.kind.${k}`, `dout.kind_help.${k}`]),
      'dout.tab.outputs', 'dout.tab.prepare',
    ]
    expect(keys.filter(k => !has(k))).toEqual([])
  })
})
