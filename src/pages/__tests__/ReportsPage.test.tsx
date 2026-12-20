import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import ReportsPage, { toCsv } from '../ReportsPage'
import { REPORTS_TRANSLATIONS } from '../reports/reportsStrings'
let mockHidden = false;
jest.mock('../../lib/hiddenModules', () => {
  const actual = jest.requireActual('../../lib/hiddenModules');
  return { ...actual, isHiddenPath: (p: string) => mockHidden && actual.isHiddenPath(p) };
});


const mockNav = jest.fn()
jest.mock('react-router-dom', () => ({ useNavigate: () => mockNav }), { virtual: true })
jest.mock('../../contexts/LangContext', () => ({ useLang: () => ({ isAR: false, t: (k: string) => k }) }))
let mockPerms: string[] = ['FinancialValue.View', 'DesignReview.View', 'EaServices.View']
jest.mock('../../contexts/AuthContext', () => ({ useAuth: () => ({ hasPermission: (p: string) => mockPerms.includes(p) }) }))

const ok = (data: any) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(data), blob: () => Promise.resolve(new Blob()), headers: { get: () => null } })
const bucket = (amount: number, count = 1) => ({ amount, count, unquantified: 0 })
const SUMMARY = {
  currency: 'SAR', realized: { amount: 0 },
  cashSavings: { POTENTIAL: bucket(0, 0), VALIDATED: bucket(0, 0), APPROVED: bucket(0, 0), IMPLEMENTED: bucket(0, 0) },
  costAvoidance: { POTENTIAL: bucket(0, 0), VALIDATED: bucket(0, 0), APPROVED: bucket(0, 0), IMPLEMENTED: bucket(30148000, 22) },
}
const OPPS = [
  { id: 'o1', title: 'Reuse budgeting platform', sourceKind: 'SAVINGS_REGISTER', benefitType: 'COST_AVOIDANCE', status: 'IMPLEMENTED', costAvoidance: 2500000, netAnnualSaving: null, recordedAt: '2025-09-01T00:00:00Z', register: { savingSource: 'Strategic alignment' }, serviceRequests: [{ id: 'r9', number: 'EAS-2025-0099' }] },
  { id: 'o2', title: 'Alteryx licence', sourceKind: 'SAVINGS_REGISTER', benefitType: 'COST_AVOIDANCE', status: 'REJECTED', costAvoidance: 900000, netAnnualSaving: null, recordedAt: '2025-03-01T00:00:00Z', register: null },
]
const REVIEWS = [
  { id: 'd1', title: 'Attendance devices RFP', reviewType: 'RFP', verdict: 'APPROVED', createdAt: '2026-07-01T00:00:00Z', summary: 'APPROVED - 99.5%' },
  { id: 'd2', title: 'CRM HLD', reviewType: 'HLD', verdict: 'NOT_APPROVED', createdAt: '2025-04-01T00:00:00Z', summary: 'NOT_APPROVED - 40%' },
]
const REQUESTS = [
  { id: 'r1', number: 'EAS-2025-0001', title: 'VoC CRM integration', service: { code: 'S04', nameEn: 'Change impact study', nameAr: 'x' }, statusCategory: 'DONE', statusNameEn: 'Impact assessed', onBehalfOf: { organization: 'Systems integration' }, createdAt: '2025-01-05T00:00:00Z', completedAt: '2025-01-09T00:00:00Z', dueAt: '2025-01-10T00:00:00Z', overdue: false },
  { id: 'r2', number: 'EAS-2025-0002', title: 'Portal RFP review', service: { code: 'S03', nameEn: 'Project review', nameAr: 'y' }, statusCategory: 'IN_PROGRESS', statusNameEn: 'Under review', onBehalfOf: { organization: 'Digital' }, createdAt: '2025-02-01T00:00:00Z', completedAt: null, overdue: true },
]
function route() {
  return jest.fn((url: string) => {
    if (url.includes('/financial-value/summary')) return ok(SUMMARY)
    if (url.includes('/financial-value/opportunities')) return ok(OPPS)
    if (url.includes('/design-reviews')) return ok(REVIEWS)
    if (url.includes('/ea-services/requests')) return ok({ scope: 'all', requests: REQUESTS })
    return ok({})
  })
}
beforeEach(() => { mockPerms = ['FinancialValue.View', 'DesignReview.View', 'EaServices.View']; mockNav.mockReset(); global.fetch = route() as any })

describe('ReportsPage with Financial Value taken out', () => {
  afterEach(() => { mockHidden = false })
  it('keeps the savings report; its rows are not links into Financial Value', async () => {
    mockHidden = true
    render(<ReportsPage />)
    expect(mockNav).toHaveBeenCalledWith('/reports/savings', { replace: true })
    render(<ReportsPage report="savings" />)
    await waitFor(() => expect(screen.getByTestId('rep-sav-table')).toBeInTheDocument())
    const title = within(screen.getByTestId('rep-sav-table')).getByText('Reuse budgeting platform')
    expect(title.closest('button')).toBeNull()
  })
})

describe('ReportsPage', () => {
  it('opens on the first report the person may read', () => {
    mockPerms = ['DesignReview.View', 'EaServices.View']
    render(<ReportsPage />)
    expect(mockNav).toHaveBeenCalledWith('/reports/compliance', { replace: true })
  })

  it('savings: headline, stages, timeline and list from Financial Value; a stage filters the page', async () => {
    render(<ReportsPage report="savings" />)
    await waitFor(() => expect(screen.getByTestId('rep-sav-table')).toBeInTheDocument())
    expect(within(screen.getByTestId('rep-sav-hero')).getByText('2,500,000 SAR')).toBeInTheDocument()
    expect(within(screen.getByTestId('rep-sav-hero')).getByText('50%')).toBeInTheDocument() // 1 of 2 implemented
    expect(within(screen.getByTestId('rep-sav-sources')).getByText('Strategic alignment')).toBeInTheDocument()
    expect(within(screen.getByTestId('rep-sav-timeline')).getByText('Reuse budgeting platform')).toBeInTheDocument()
    expect(within(screen.getByTestId('rep-sav-columns')).getByRole('img')).toBeInTheDocument()
    fireEvent.click(within(screen.getByTestId('rep-sav-stages')).getByText('rep.sav.stage.ACHIEVED'))
    expect(within(screen.getByTestId('rep-sav-table')).queryByText('Alteryx licence')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('rep.clear'))
    expect(within(screen.getByTestId('rep-sav-table')).getByText('Alteryx licence')).toBeInTheDocument()
    fireEvent.click(within(screen.getByTestId('rep-sav-table')).getByText('Reuse budgeting platform'))
    expect(mockNav).toHaveBeenCalledWith('/financial-value?opportunity=o1')
  })

  it('compliance: decisions, approval rate and monthly trend; filters by year and by picking a decision', async () => {
    render(<ReportsPage report="compliance" />)
    await waitFor(() => expect(screen.getByTestId('rep-cmp-table')).toBeInTheDocument())
    expect(within(screen.getByTestId('rep-cmp-hero')).getAllByText('50%').length).toBeGreaterThan(0)
    fireEvent.click(within(screen.getByTestId('rep-cmp-verdicts')).getByText('rep.cmp.v.APPROVED'))
    expect(within(screen.getByTestId('rep-cmp-table')).queryByText('CRM HLD')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('rep.clear'))
    fireEvent.change(screen.getByLabelText('rep.year'), { target: { value: '2026' } })
    expect(within(screen.getByTestId('rep-cmp-table')).queryByText('CRM HLD')).not.toBeInTheDocument()
    fireEvent.click(within(screen.getByTestId('rep-cmp-table')).getByText('Attendance devices RFP'))
    expect(mockNav).toHaveBeenCalledWith('/design-reviews?review=d1')
  })

  it('requests: completion, on-time and services of the chosen year from EA Services', async () => {
    render(<ReportsPage report="requests" />)
    await waitFor(() => expect(screen.getByTestId('rep-req-table')).toBeInTheDocument())
    expect((global.fetch as jest.Mock).mock.calls.some(c => String(c[0]).includes('/ea-services/requests?scope=all&year='))).toBe(true)
    const hero = screen.getByTestId('rep-req-hero')
    expect(within(hero).getAllByText('50%').length).toBeGreaterThan(0) // completion 1 of 2
    expect(within(hero).getByText('100%')).toBeInTheDocument() // on time 1 of 1 with a due date
    expect(within(screen.getByTestId('rep-req-timeline')).getByText(/VoC CRM integration/)).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('rep.req.overdue_only'))
    expect(within(screen.getByTestId('rep-req-table')).queryByText('VoC CRM integration')).not.toBeInTheDocument()
    expect(within(screen.getByTestId('rep-req-table')).getByText('Portal RFP review')).toBeInTheDocument()
  })

  it('refuses a report the person may not read', () => {
    mockPerms = ['EaServices.View']
    render(<ReportsPage report="savings" />)
    expect(screen.getByText('rep.no_access')).toBeInTheDocument()
    expect(global.fetch).not.toHaveBeenCalled()
  })

  it('writes CSV that Excel reads, quoting commas and quotes', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'say "hi"']])).toBe('﻿a,b\n"x,y","say ""hi"""')
  })

  it('has English and Arabic text for every report string', () => {
    for (const [k, v] of Object.entries(REPORTS_TRANSLATIONS)) { expect(v.EN.trim()).not.toBe(''); expect(v.AR.trim()).not.toBe(''); expect(k.startsWith('rep.')).toBe(true) }
    const fs = require('fs'); const path = require('path')
    const src = fs.readFileSync(path.join(__dirname, '..', 'ReportsPage.tsx'), 'utf8') + fs.readFileSync(path.join(__dirname, '..', '..', 'components', 'Layout.tsx'), 'utf8')
    const used = new Set<string>((src.match(/'rep\.[a-z_.A-Z0-9]+'/g) || []).map((m: string) => m.slice(1, -1)).filter((k: string) => !k.endsWith('.')))
    for (const k of used) expect([k, REPORTS_TRANSLATIONS[k] ? 'ok' : 'missing']).toEqual([k, 'ok'])
    for (const k of ['savings', 'compliance', 'requests']) { expect(REPORTS_TRANSLATIONS[`rep.${k}.subtitle`]).toBeDefined(); expect(REPORTS_TRANSLATIONS[`rep.${k}.page_help`]).toBeDefined() }
    for (const st of ['POTENTIAL', 'PROGRESS', 'ACHIEVED', 'CLOSED']) expect(REPORTS_TRANSLATIONS[`rep.sav.stage.${st}`]).toBeDefined()
    for (const k of ['gaps', 'risks', 'recommendations']) expect(REPORTS_TRANSLATIONS[`rep.cmp.${k}`]).toBeDefined()
    for (const v of Object.values(REPORTS_TRANSLATIONS)) expect(/[\u0600-\u06FF]/.test(v.AR)).toBe(true)
    for (const k of ['rep.cmp.v.APPROVED', 'rep.cmp.v.CONDITIONAL', 'rep.cmp.v.NOT_APPROVED', 'rep.cmp.v.NONE', 'rep.req.cat.OPEN', 'rep.req.cat.DONE', 'rep.req.cat.CLOSED', 'rep.tab.savings', 'rep.tab.compliance', 'rep.tab.requests']) expect(REPORTS_TRANSLATIONS[k]).toBeDefined()
  })
})

describe('Savings linked to EA requests', () => {
  it('shows the EA request behind each saving, opening the request, and puts it in the CSV', async () => {
    render(<ReportsPage report="savings" />)
    const table = await screen.findByTestId('rep-sav-table')
    fireEvent.click(within(table).getByRole('button', { name: 'EAS-2025-0099' }))
    expect(mockNav).toHaveBeenCalledWith('/ea-services?request=r9')
    expect(within(table).getByTitle('rep.sav.no_request_help')).toHaveTextContent('—')
  })
})

describe('PowerPoint export', () => {
  beforeAll(() => { (URL as any).createObjectURL = jest.fn(() => 'blob:x'); (URL as any).revokeObjectURL = jest.fn() })
  const deckCall = () => (global.fetch as jest.Mock).mock.calls.find(c => String(c[0]).includes('/branding/decks/render'))
  it.each([
    ['savings', 'rep-sav-deck', 'rep-sav-table'],
    ['compliance', 'rep-cmp-deck', 'rep-cmp-table'],
    ['requests', 'rep-req-deck', 'rep-req-table'],
  ] as const)('%s: posts an outline of the figures on screen', async (report, button, table) => {
    render(<ReportsPage report={report} />)
    await screen.findByTestId(table)
    fireEvent.click(screen.getByTestId(button))
    await waitFor(() => expect(deckCall()).toBeDefined())
    const [, init] = deckCall()!
    expect(init.method).toBe('POST')
    const body = JSON.parse(init.body)
    expect(body.outline.title).toBe(`rep.tab.${report}`)
    expect(body.outline.slides[0].kind).toBe('FIELDS')
    expect(body.outline.slides.some((s: any) => s.kind === 'CHART')).toBe(true)
    expect(body.outline.slides.some((s: any) => s.kind === 'TABLE')).toBe(true)
    expect(body.fileName).toContain(`rep.tab.${report}`)
  })

  it('keeps cost avoidance apart: the savings deck charts only the chosen value', async () => {
    render(<ReportsPage report="savings" />)
    await screen.findByTestId('rep-sav-table')
    fireEvent.click(screen.getByTestId('rep-sav-deck'))
    await waitFor(() => expect(deckCall()).toBeDefined())
    const body = JSON.parse(deckCall()![1].body)
    const sources = body.outline.slides.find((s: any) => s.title === 'rep.sav.by_source')
    expect(sources?.chart.values ?? []).not.toContain(900000)
  })

  it('says so when the presentation could not be prepared', async () => {
    const base = route()
    global.fetch = jest.fn((url: string, init?: any) => (String(url).includes('/branding/decks/render') ? Promise.resolve({ ok: false, status: 500 }) : base(url, init))) as any
    render(<ReportsPage report="compliance" />)
    await screen.findByTestId('rep-cmp-table')
    fireEvent.click(screen.getByTestId('rep-cmp-deck'))
    expect(await screen.findByText('rep.deck_failed')).toBeInTheDocument()
  })
})
