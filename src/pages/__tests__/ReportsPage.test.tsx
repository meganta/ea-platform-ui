import { render, screen, fireEvent, waitFor, within } from '@testing-library/react'
import ReportsPage, { toCsv } from '../ReportsPage'
import { REPORTS_TRANSLATIONS } from '../reports/reportsStrings'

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
  { id: 'o1', title: 'Reuse budgeting platform', sourceKind: 'SAVINGS_REGISTER', benefitType: 'COST_AVOIDANCE', status: 'IMPLEMENTED', costAvoidance: 2500000, netAnnualSaving: null },
  { id: 'o2', title: 'Alteryx licence', sourceKind: 'SAVINGS_REGISTER', benefitType: 'COST_AVOIDANCE', status: 'REJECTED', costAvoidance: 900000, netAnnualSaving: null },
]
const REVIEWS = [
  { id: 'd1', title: 'Attendance devices RFP', reviewType: 'RFP', verdict: 'APPROVED', createdAt: '2026-07-01T00:00:00Z', summary: 'APPROVED - 99.5%' },
  { id: 'd2', title: 'CRM HLD', reviewType: 'HLD', verdict: 'NOT_APPROVED', createdAt: '2025-04-01T00:00:00Z', summary: 'NOT_APPROVED - 40%' },
]
const REQUESTS = [
  { id: 'r1', number: 'EAS-2025-0001', title: 'VoC CRM integration', service: { code: 'S04', nameEn: 'Change impact study', nameAr: 'x' }, statusCategory: 'DONE', statusNameEn: 'Impact assessed', onBehalfOf: { organization: 'Systems integration' }, createdAt: '2025-01-05T00:00:00Z', completedAt: '2025-01-09T00:00:00Z', overdue: false },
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

describe('ReportsPage', () => {
  it('shows savings and cost avoidance from Financial Value and opens an opportunity', async () => {
    render(<ReportsPage />)
    await waitFor(() => expect(screen.getByTestId('rep-sav-table')).toBeInTheDocument())
    expect(within(screen.getByTestId('rep-sav-tiles')).getByText('30,148,000 SAR')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('rep.status'), { target: { value: 'IMPLEMENTED' } })
    expect(screen.queryByText('Alteryx licence')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Reuse budgeting platform'))
    expect(mockNav).toHaveBeenCalledWith('/financial-value?opportunity=o1')
  })

  it('lists compliance reviews with counts by decision and filters by year', async () => {
    render(<ReportsPage />)
    fireEvent.click(await screen.findByText(/rep\.tab\.compliance/))
    await waitFor(() => expect(screen.getByTestId('rep-cmp-table')).toBeInTheDocument())
    const tiles = screen.getByTestId('rep-cmp-tiles')
    expect(within(tiles).getAllByText('1')).toHaveLength(2) // one approved, one not approved
    fireEvent.change(screen.getByLabelText('rep.year'), { target: { value: '2026' } })
    expect(screen.queryByText('CRM HLD')).not.toBeInTheDocument()
    fireEvent.click(screen.getByText('Attendance devices RFP'))
    expect(mockNav).toHaveBeenCalledWith('/design-reviews?review=d1')
  })

  it('tracks EA requests of the chosen year from EA Services', async () => {
    render(<ReportsPage />)
    fireEvent.click(await screen.findByText(/rep\.tab\.requests/))
    await waitFor(() => expect(screen.getByTestId('rep-req-table')).toBeInTheDocument())
    expect((global.fetch as jest.Mock).mock.calls.some(c => String(c[0]).includes('/ea-services/requests?scope=all&year='))).toBe(true)
    fireEvent.click(screen.getByLabelText('rep.req.overdue_only'))
    expect(screen.queryByText('VoC CRM integration')).not.toBeInTheDocument()
    expect(screen.getByText('Portal RFP review')).toBeInTheDocument()
  })

  it('shows only the reports the person may read', async () => {
    mockPerms = ['EaServices.View']
    render(<ReportsPage />)
    await waitFor(() => expect(screen.getByTestId('rep-req-table')).toBeInTheDocument())
    expect(screen.queryByText(/rep\.tab\.savings/)).not.toBeInTheDocument()
  })

  it('writes CSV that Excel reads, quoting commas and quotes', () => {
    expect(toCsv(['a', 'b'], [['x,y', 'say "hi"']])).toBe('﻿a,b\n"x,y","say ""hi"""')
  })

  it('has English and Arabic text for every report string', () => {
    for (const [k, v] of Object.entries(REPORTS_TRANSLATIONS)) { expect(v.EN.trim()).not.toBe(''); expect(v.AR.trim()).not.toBe(''); expect(k.startsWith('rep.')).toBe(true) }
    for (const k of ['rep.cmp.v.APPROVED', 'rep.cmp.v.CONDITIONAL', 'rep.cmp.v.NOT_APPROVED', 'rep.cmp.v.NONE', 'rep.req.cat.OPEN', 'rep.req.cat.DONE', 'rep.req.cat.CLOSED', 'rep.tab.savings', 'rep.tab.compliance', 'rep.tab.requests']) expect(REPORTS_TRANSLATIONS[k]).toBeDefined()
  })
})
