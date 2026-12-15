import { render, screen, fireEvent, waitFor, act } from '@testing-library/react'
import PlanLibrary, { PlanDocumentsCard } from '../PlanLibrary'

let mockIsAR = false
let mockRole = 'ARCHITECT'
jest.mock('../../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: mockIsAR }) }))
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { role: mockRole }, hasPermission: () => true }) }))

const REPORT = { id: 'r1', planId: 'p1', relatedPlanIds: [], kind: 'PROGRESS_REPORT', title: 'Communication plan report 2025', year: 2025, issuedAt: '2025-12-15T00:00:00.000Z', achievementPct: 86, fileName: 'report.pptx', mimeType: 'x', size: 3_200_000, pageCount: 19, previewCount: 0, createdAt: '2026-12-15T00:00:00.000Z' }
const PLANDOC = { ...REPORT, id: 'd1', kind: 'PLAN', title: 'Communication plan 2025', issuedAt: '2025-01-10T00:00:00.000Z', achievementPct: null, version: 'V1.0', approvedBy: 'Director', previewCount: 2 }
const LOOSE = { ...REPORT, id: 'm1', planId: null, kind: 'ASSESSMENT_REPORT', title: 'Capability maturity 2024', year: 2024, issuedAt: '2024-05-23T00:00:00.000Z', achievementPct: null }
const LIB = {
  totals: { plans: 1, documents: 3, reports: 2, firstYear: 2024, lastYear: 2025 },
  years: [
    { year: 2025, documents: [], plans: [{
      id: 'p1', nameEn: 'Communication plan 2025', nameAr: 'خطة التواصل 2025', status: 'COMPLETED', periodLabel: '2025', createdAt: '2026-12-15', issuedAt: '2025-01-10T00:00:00.000Z',
      approvedBy: 'Director', version: 'V1.0', year: 2025, years: [2025, 2026], documents: [PLANDOC, REPORT], planDocuments: 1, reports: 1,
      reportedAchievementPct: 86, reportedAt: '2025-12-15T00:00:00.000Z', planType: { nameEn: 'Awareness', nameAr: 'توعية' },
      activityProgress: { total: 2, done: 1, inProgress: 1, delayed: 0, planned: 0, cancelled: 0 },
      schedule: [{ name: 'Gartner workshop', start: '2025-03', end: '2025-04', status: 'DONE' }],
    }] },
    { year: 2024, plans: [], documents: [LOOSE] },
  ],
}

let calls: Array<{ url: string; method: string; body?: any }>
function mockApi(lib: any = LIB) {
  calls = []
  global.fetch = jest.fn().mockImplementation((url: string, opts: any = {}) => {
    const method = opts.method || 'GET'
    calls.push({ url, method, body: opts.body })
    let body: any = {}
    if (url.endsWith('/ea-planning/library')) body = lib
    else if (url.includes('/outline')) body = url.includes('/d1/') ? { pages: [{ n: 1, title: 'Cover', text: '' }, { n: 2, title: 'Goals', text: 'a' }], previewCount: 2 } : { pages: [{ n: 1, title: 'Report cover', text: 'Completion 86%' }], previewCount: 0 }
    else if (url.includes('/documents?planId=')) body = [PLANDOC, REPORT]
    else if (method === 'POST' && url.endsWith('/ea-planning/documents')) body = { id: 'new' }
    else if (method === 'DELETE') body = { removed: true }
    if (url.includes('/pages/') || url.endsWith('/file')) return Promise.resolve({ ok: true, status: 200, blob: () => Promise.resolve(new Blob(['x'])) })
    return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) })
  }) as any
}

beforeEach(() => {
  mockIsAR = false
  mockRole = 'ARCHITECT'
  mockApi()
  ;(global as any).URL.createObjectURL = jest.fn(() => 'blob:page')
  ;(global as any).URL.revokeObjectURL = jest.fn()
})

describe('PlanLibrary', () => {
  it('shows plans by year with their own dates, reported achievement and documents', async () => {
    render(<PlanLibrary />)
    expect(await screen.findByText('Communication plan 2025', { selector: '.pl-plan-name' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '2025' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: '2024' })).toBeInTheDocument()
    expect(screen.getAllByText('10 January 2025').length).toBeGreaterThan(0)
    expect(screen.getAllByText(/15 December 2025/).length).toBeGreaterThan(0)
    expect(screen.getByText('86%', { selector: 'b' })).toBeInTheDocument()
    expect(screen.getByText('Communication plan report 2025')).toBeInTheDocument()
    expect(screen.getByText('Capability maturity 2024')).toBeInTheDocument()
    expect(screen.getByText('Gartner workshop')).toBeInTheDocument()
  })

  it('filters by year and kind', async () => {
    render(<PlanLibrary />)
    await screen.findByText('Capability maturity 2024')
    fireEvent.click(screen.getByRole('tab', { name: '2024' }))
    expect(screen.queryByText('Communication plan report 2025')).not.toBeInTheDocument()
    expect(screen.getByText('Capability maturity 2024')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'planlib.all_years' }))
    fireEvent.change(screen.getByLabelText('planlib.form.kind'), { target: { value: 'PROGRESS_REPORT' } })
    expect(screen.getByText('Communication plan report 2025')).toBeInTheDocument()
    expect(screen.queryByText('Capability maturity 2024')).not.toBeInTheDocument()
  })

  it('opens a document with page pictures, pages through it, and downloads the original', async () => {
    render(<PlanLibrary />)
    fireEvent.click(await screen.findByText('Communication plan 2025', { selector: 'button' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    await waitFor(() => expect(calls.some(c => c.url.endsWith('/documents/d1/pages/1'))).toBe(true))
    expect(await screen.findByAltText('planlib.viewer.page')).toBeInTheDocument()
    fireEvent.click(screen.getByText('planlib.viewer.next'))
    await waitFor(() => expect(calls.some(c => c.url.endsWith('/documents/d1/pages/2'))).toBe(true))
    const click = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    await act(async () => { fireEvent.click(screen.getAllByText(/planlib.download/)[0]) })
    await waitFor(() => expect(calls.some(c => c.url.endsWith('/documents/d1/file'))).toBe(true))
    click.mockRestore()
  })

  it('shows the slide text when a document has no page pictures', async () => {
    render(<PlanLibrary />)
    await screen.findByText('Communication plan report 2025')
    fireEvent.click(screen.getAllByText('planlib.view')[1])
    expect(await screen.findByText('Report cover')).toBeInTheDocument()
    expect(screen.getByText('planlib.viewer.text_only')).toBeInTheDocument()
  })

  it('uploads a report with its own dates as multipart', async () => {
    render(<PlanLibrary />)
    fireEvent.click(await screen.findByText('planlib.add'))
    fireEvent.click(screen.getByText('planlib.form.save'))
    expect(screen.getByText('planlib.form.need_file')).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('planlib.form.file'), { target: { files: [new File(['x'], 'report.pptx')] } })
    fireEvent.change(screen.getByLabelText('planlib.form.title'), { target: { value: 'H1 report' } })
    fireEvent.change(screen.getByLabelText('planlib.form.kind', { selector: '#pl-kind' }), { target: { value: 'PROGRESS_REPORT' } })
    fireEvent.change(screen.getByLabelText('planlib.issued'), { target: { value: '2026-07-05' } })
    fireEvent.change(screen.getByLabelText('planlib.form.achievement'), { target: { value: '60' } })
    await act(async () => { fireEvent.click(screen.getByText('planlib.form.save')) })
    const post = calls.find(c => c.method === 'POST')!
    expect(post.url).toMatch(/\/ea-planning\/documents$/)
    const form = post.body as FormData
    expect(form.get('title')).toBe('H1 report')
    expect(form.get('kind')).toBe('PROGRESS_REPORT')
    expect(form.get('issuedAt')).toBe('2026-07-05')
    expect(form.get('achievementPct')).toBe('60')
  })

  it('hides editing from readers', async () => {
    mockRole = 'REVIEWER'
    render(<PlanLibrary />)
    await screen.findByText('Communication plan report 2025')
    expect(screen.queryByText('planlib.add')).not.toBeInTheDocument()
    expect(screen.queryByText('planlib.delete')).not.toBeInTheDocument()
    expect(screen.getAllByText('planlib.view').length).toBeGreaterThan(0)
  })

  it('deletes a document after confirmation', async () => {
    jest.spyOn(window, 'confirm').mockReturnValue(true)
    render(<PlanLibrary />)
    await screen.findByText('Communication plan report 2025')
    await act(async () => { fireEvent.click(screen.getAllByText('planlib.delete')[1]) })
    expect(calls.some(c => c.method === 'DELETE' && c.url.endsWith('/documents/r1'))).toBe(true)
  })

  it('reads right to left in Arabic with the Arabic plan name', async () => {
    mockIsAR = true
    const { container } = render(<PlanLibrary />)
    expect(await screen.findByText('خطة التواصل 2025', { selector: '.pl-plan-name' })).toBeInTheDocument()
    expect(container.querySelector('.pl-root')!.getAttribute('dir')).toBe('rtl')
  })

  it('says when the library is empty', async () => {
    mockApi({ totals: { plans: 0, documents: 0, reports: 0, firstYear: null, lastYear: null }, years: [] })
    render(<PlanLibrary />)
    expect(await screen.findByText('planlib.empty')).toBeInTheDocument()
  })
})

describe('PlanDocumentsCard', () => {
  it('lists the plan\'s documents', async () => {
    render(<PlanDocumentsCard planId="p1" planOptions={[{ id: 'p1', name: 'Communication' }]} />)
    expect(await screen.findByText('Communication plan report 2025')).toBeInTheDocument()
    expect(calls[0].url).toContain('/ea-planning/documents?planId=p1')
  })
})
