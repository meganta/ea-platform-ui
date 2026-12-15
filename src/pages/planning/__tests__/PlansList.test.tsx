import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import PlansList from '../PlansList'
import { groupPlansByYear, planCategory, planYearOf } from '../planCategories'
import { PLAN_LIBRARY_TRANSLATIONS } from '../planLibraryStrings'

let mockIsAR = false
jest.mock('../../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: mockIsAR }) }))

const PLANS = [
  { id: 'a', nameEn: 'Communication plan 2025', nameAr: 'خطة التواصل 2025', status: 'COMPLETED', periodStart: '2025-01-01', progressPct: 100, planType: { code: 'COMMUNICATION_ENGAGEMENT', nameEn: 'Communication', nameAr: 'التواصل' } },
  { id: 'c', nameEn: 'Development cycles 2026', nameAr: 'دورات التطوير 2026', status: 'ACTIVE', periodLabel: 'FY 2026', progressPct: 30, planType: { code: 'ADM_CYCLE', nameEn: 'Development cycles', nameAr: 'دورات التطوير' } },
  { id: 'd', nameEn: 'Team development 2026', status: 'ACTIVE', issuedAt: '2026-02-01', progressPct: 0, planType: { code: 'TEAM_DEVELOPMENT', nameEn: 'Team development', nameAr: 'تطوير قدرات الفريق' } },
]

describe('planCategories', () => {
  it('gives each category its own icon and a fallback', () => {
    expect(planCategory('ADM_CYCLE').icon).not.toBe(planCategory('TEAM_DEVELOPMENT').icon)
    expect(planCategory('TEAM_DEVELOPMENT').icon).not.toBe(planCategory('AWARENESS_CAPABILITY').icon)
    expect(planCategory('UNKNOWN').icon).toBe(planCategory(null).icon)
  })
  it('takes the year from period start, issue date, label, then entry date', () => {
    expect(planYearOf({ periodStart: '2025-01-01', issuedAt: '2024-12-01' })).toBe(2025)
    expect(planYearOf({ issuedAt: '2026-02-01' })).toBe(2026)
    expect(planYearOf({ periodLabel: 'FY 2027' })).toBe(2027)
    expect(planYearOf({ createdAt: '2024-05-01' })).toBe(2024)
    expect(planYearOf({})).toBeNull()
  })
  it('groups newest year first with no-year last', () => {
    const g = groupPlansByYear([...PLANS, { id: 'x' } as any])
    expect(g.map(y => y.year)).toEqual([2026, 2025, null])
    expect(g[0].plans.map(p => p.id).sort()).toEqual(['c', 'd'])
  })
})

describe('PlansList', () => {
  const api = () => ({ get: jest.fn().mockResolvedValue(PLANS), del: jest.fn().mockResolvedValue({}) })
  beforeEach(() => { mockIsAR = false })

  it('shows plans under their years with category icons and opens one', async () => {
    const a = api(); const onOpen = jest.fn()
    render(<PlansList api={a} onOpen={onOpen} />)
    expect(await screen.findByText('2026')).toBeInTheDocument()
    expect(screen.getByText('2025')).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: 'Development cycles' }).length).toBeGreaterThan(0)
    fireEvent.click(screen.getByText('Development cycles 2026'))
    expect(onOpen).toHaveBeenCalledWith('c')
  })

  it('filters by category and status', async () => {
    const a = api()
    render(<PlansList api={a} onOpen={jest.fn()} />)
    await screen.findByText('Team development 2026')
    fireEvent.click(screen.getAllByRole('button', { name: /Communication/ })[0])
    expect(screen.queryByText('Team development 2026')).not.toBeInTheDocument()
    expect(screen.getByText('Communication plan 2025')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('planlib.list.status'), { target: { value: 'ACTIVE' } })
    await waitFor(() => expect(a.get).toHaveBeenLastCalledWith('/ea-planning/plans?status=ACTIVE'))
  })

  it('uses Arabic names in Arabic', async () => {
    mockIsAR = true
    render(<PlansList api={api()} onOpen={jest.fn()} />)
    expect(await screen.findByText('دورات التطوير 2026')).toBeInTheDocument()
  })

  it('has EN and AR text for every list string', () => {
    for (const k of ['title', 'help', 'status', 'all_statuses', 'category', 'all_categories', 'no_type', 'no_year', 'empty', 'issued', 'delete', 'delete_confirm']) {
      const e = PLAN_LIBRARY_TRANSLATIONS[`planlib.list.${k}`]
      expect(e?.EN).toBeTruthy(); expect(e?.AR).toBeTruthy()
    }
  })
})
