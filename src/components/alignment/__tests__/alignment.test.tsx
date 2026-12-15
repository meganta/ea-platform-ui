import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import * as fs from 'fs'
import * as path from 'path'
import { AlignmentCoverage, AlignmentOverview } from '../AlignmentViews'
import { alignmentStats, coverageMatrix, goalStories, splitCode } from '../alignmentModel'
import { ALIGNMENT_TRANSLATIONS } from '../alignmentStrings'
import StrategicAlignmentPanel from '../../StrategicAlignmentPanel'
import { alignmentApi } from '../../../lib/strategy-alignment'

jest.mock('../../../lib/strategy-alignment', () => ({
  ...jest.requireActual('../../../lib/strategy-alignment'),
  alignmentApi: { latest: jest.fn(), start: jest.fn(), importWorkbook: jest.fn(), decide: jest.fn(), addLink: jest.fn(), setValue: jest.fn(), export: jest.fn() },
}))
const api = alignmentApi as jest.Mocked<typeof alignmentApi>
const t = (key: string) => key

const n = (level: string, title: string, extra: any = {}) => ({ key: `${level}:${title}`, id: title, level, title, source: { kind: 'WORKBOOK' }, ...extra }) as any
const L = (from: any, to: any, status = 'CONFIRMED') => ({ id: `${from.key}>${to.key}`, fromKey: from.key, toKey: to.key, fromLevel: from.level, toLevel: to.level, rationale: 'r', confidence: 1, status }) as any

const b1 = n('BUSINESS_GOAL', '1- Grow employment'); const b6 = n('BUSINESS_GOAL', '6- Career paths')
const dt1 = n('DT_GOAL', 'DT1- Unified experience'); const dt4 = n('DT_GOAL', 'DT4- Next-gen infrastructure')
const g1 = n('EA_GOAL', 'G1- One beneficiary profile', { description: '(Beneficiary centricity)' }); const g5 = n('EA_GOAL', 'G5- Cloud at lower cost'); const e2 = n('EA_GOAL', 'E2- Trusted repository')
const k1 = n('EA_KPI', 'EA-01- Platforms on the profile', { formula: 'platforms / target', target: '80%' })
const v1 = n('EA_VALUE', 'One trusted source'); const v5 = n('EA_VALUE', 'A rationalised portfolio')
const m05 = n('EA_FUNCTION', 'M05-Assess and design'); const m08 = n('EA_FUNCTION', 'M08-Spend efficiency')
const s06 = n('EA_SERVICE', 'S06-EA development cycle'); const s12 = n('EA_SERVICE', 'S12-Portfolio rationalisation'); const s11 = n('EA_SERVICE', 'S11-EA culture')
const p07 = n('EA_PROCEDURE', 'P07-Analyse data'); const p01 = n('EA_PROCEDURE', 'P01-Analyse infrastructure'); const p26 = n('EA_PROCEDURE', 'P26-Rationalise the portfolio')
const k21 = n('OP_KPI', 'K21-Cycle stages complete', { formula: 'applied / stages' }); const k24 = n('OP_KPI', 'K24-Savings realised')
const nodes = [b1, b6, dt1, dt4, g1, g5, e2, k1, v1, v5, m05, m08, s06, s12, s11, p07, p01, p26, k21, k24]
const links = [L(dt1, b1), L(dt1, b6), L(dt4, b1), L(g1, dt1), L(g5, dt4), L(k1, g1), L(v1, g1), L(v5, g5), L(m05, v1), L(m05, v5), L(m08, v5), L(s06, m05), L(s12, m08), L(p07, s06), L(p01, s06), L(p26, s12), L(k21, p07), L(k24, p26), L(k21, p01, 'REJECTED')]
// Agreed rows: G1 is delivered by S06 through P07 only; G5 by S12/P26 and S06/P01. DT1 serves business goal 1 on G1's row.
const paths = [
  { BUSINESS_GOAL: [b1.key], DT_GOAL: [dt1.key], EA_GOAL: [g1.key], EA_KPI: [k1.key], EA_VALUE: [v1.key], EA_FUNCTION: [m05.key], EA_SERVICE: [s06.key], EA_PROCEDURE: [p07.key], OP_KPI: [k21.key] },
  { BUSINESS_GOAL: [b1.key], DT_GOAL: [dt4.key], EA_GOAL: [g5.key], EA_VALUE: [v5.key], EA_FUNCTION: [m08.key], EA_SERVICE: [s12.key], EA_PROCEDURE: [p26.key], OP_KPI: [k24.key] },
  { BUSINESS_GOAL: [b1.key], DT_GOAL: [dt4.key], EA_GOAL: [g5.key], EA_VALUE: [v5.key], EA_FUNCTION: [m05.key], EA_SERVICE: [s06.key], EA_PROCEDURE: [p01.key] },
]

describe('alignment model', () => {
  it('splits an element code from its text', () => {
    expect(splitCode('G1- One profile')).toEqual({ code: 'G1', text: 'One profile' })
    expect(splitCode('EA-05- Savings')).toEqual({ code: 'EA-05', text: 'Savings' })
    expect(splitCode('S12-Portfolio')).toEqual({ code: 'S12', text: 'Portfolio' })
    expect(splitCode('No code here')).toEqual({ code: '', text: 'No code here' })
  })

  it('tells each EA goal\'s story from its agreed rows only', () => {
    const [second, third, first] = goalStories(nodes, links, paths) // in the order the strategy gives them
    expect(first.goal).toBe(e2)
    expect(first.agreed).toBe(false)
    expect(first.services).toEqual([])
    expect(second.goal).toBe(g1)
    expect(second.agreed).toBe(true)
    expect(second.businessGoals).toEqual([b1]) // not 6, though DT1 also serves it elsewhere
    expect(second.services.map(s => s.service)).toEqual([s06])
    expect(second.services[0].procedures).toEqual([{ procedure: p07, kpis: [k21] }]) // not P01, which S06 does for G5
    expect(second.kpis).toEqual([k1])
    expect(third.services.map(s => s.service)).toEqual([s06, s12])
  })

  it('follows live links when there are no agreed rows, never rejected ones', () => {
    const g1Story = goalStories(nodes, links).find(s => s.goal === g1)!
    expect(g1Story.agreed).toBe(false)
    expect(g1Story.businessGoals).toEqual([b1, b6])
    expect(g1Story.services[0].procedures.map(p => p.procedure)).toEqual([p01, p07])
    expect(g1Story.services[0].procedures[0].kpis).toEqual([])
  })

  it('separates direct delivery from a shared function, and names the gaps', () => {
    const m = coverageMatrix(nodes, links, paths)
    expect(m.cell(s06.key, g1.key)).toEqual({ coverage: 'DIRECT', procedures: 1 })
    expect(m.cell(s12.key, g5.key).coverage).toBe('DIRECT')
    expect(m.cell(s12.key, g1.key).coverage).toBe('NONE')
    expect(m.orphanServices).toEqual([s11])
    expect(m.uncoveredGoals).toEqual([e2])
    const noRows = coverageMatrix(nodes, links)
    expect(noRows.cell(s06.key, g5.key).coverage).toBe('DIRECT')
  })

  it('counts levels, KPIs and confirmed links', () => {
    const s = alignmentStats(nodes, links)
    expect(s.levels.find(l => l.level === 'EA_SERVICE')!.count).toBe(3)
    expect(s.kpis).toBe(3)
    expect(s.kpisWithFormula).toBe(2)
    expect(s.links).toBe(18)
    expect(s.confirmed).toBe(18)
  })
})

describe('alignment views', () => {
  it('shows the chain counts and one story card per EA goal', () => {
    render(<AlignmentOverview t={t} nodes={nodes} links={links} paths={paths as any} gaps={2} />)
    expect(within(screen.getByTestId('al-count-EA_SERVICE')).getByText('3')).toBeInTheDocument()
    const card = screen.getByTestId('al-goal-G1')
    expect(within(card).getByRole('heading', { name: 'One beneficiary profile' })).toBeInTheDocument()
    expect(card).toHaveTextContent('(Beneficiary centricity)')
    expect(card).toHaveTextContent('strategy.align.ov.agreed')
    expect(card).toHaveTextContent('80%')
    expect(card).toHaveTextContent('platforms / target')
    expect(card).toHaveTextContent('One trusted source')
    expect(card).toHaveTextContent('Analyse data')
    expect(card).not.toHaveTextContent('Analyse infrastructure')
    expect(screen.getByTestId('al-goal-E2')).toHaveTextContent('strategy.align.ov.no_services')
  })

  it('opens every service\'s procedures at once', () => {
    render(<AlignmentOverview t={t} nodes={nodes} links={links} paths={paths as any} gaps={0} />)
    const details = () => Array.from(document.querySelectorAll('details.al-service')) as HTMLDetailsElement[]
    expect(details().every(d => !d.open)).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: 'strategy.align.ov.expand_all' }))
    expect(details().every(d => d.open)).toBe(true)
  })

  it('draws the services x goals matrix with totals and gaps', () => {
    render(<AlignmentCoverage t={t} nodes={nodes} links={links} paths={paths as any} />)
    expect(screen.getAllByRole('columnheader')).toHaveLength(5)
    expect(screen.getAllByRole('columnheader')[1]).toHaveTextContent('G1') // source order, enablers last
    expect(screen.getAllByLabelText(/strategy.align.cov.cell/).length).toBeGreaterThan(0)
    expect(screen.getByText('strategy.align.cov.uncovered')).toBeInTheDocument()
    expect(screen.getByText('strategy.align.cov.orphans')).toBeInTheDocument()
    expect(screen.getByText('strategy.align.cov.functions_title')).toBeInTheDocument()
  })
})

describe('alignment panel import', () => {
  beforeEach(() => {
    jest.clearAllMocks()
    api.latest.mockResolvedValue({ run: { id: 'r', status: 'READY', trigger: 'IMPORT', sources: { EA: { kind: 'WORKBOOK', fileName: 'a.xlsx' }, WORKBOOK: { fileName: 'a.xlsx', paths } }, summary: null, warnings: [], createdAt: '' }, nodes, links, gaps: [], rows: [], results: [], year: 2026 } as any)
    api.importWorkbook.mockResolvedValue({ id: 'r2', status: 'READY', elements: 20, links: 18, rows: 3 })
  })

  it('opens on the impact chain and names the workbook as the source', async () => {
    render(<StrategicAlignmentPanel t={t} canPrepare canReview />)
    expect(await screen.findByTestId('al-goal-G1')).toBeInTheDocument()
    expect(screen.getByText('strategy.align.source.workbook')).toBeInTheDocument()
  })

  it('imports the agreed workbook and reports what was recorded', async () => {
    render(<StrategicAlignmentPanel t={t} canPrepare canReview />)
    await screen.findByTestId('al-goal-G1')
    const file = new File(['x'], 'alignment.xlsx')
    await act(async () => { fireEvent.change(screen.getByLabelText('strategy.align.import_label'), { target: { files: [file] } }) })
    await waitFor(() => expect(api.importWorkbook).toHaveBeenCalledWith(file))
    expect(await screen.findByText('strategy.align.import_done')).toBeInTheDocument()
  })

  it('hides the import from people who cannot review', async () => {
    render(<StrategicAlignmentPanel t={t} canPrepare={false} canReview={false} />)
    await screen.findByTestId('al-goal-G1')
    expect(screen.queryByLabelText('strategy.align.import_label')).not.toBeInTheDocument()
  })
})

describe('alignment strings', () => {
  it('has English and Arabic for every key the alignment views use', () => {
    const lang = fs.readFileSync(path.join(__dirname, '../../../contexts/LangContext.tsx'), 'utf8')
    const used = ['../AlignmentViews.tsx', '../../StrategicAlignmentPanel.tsx'].flatMap(f => Array.from(fs.readFileSync(path.join(__dirname, f), 'utf8').matchAll(/t\('(strategy\.align\.[^']+)'\)/g)).map(m => m[1]))
    const families = ['strategy.align.view.overview', 'strategy.align.view.coverage', 'strategy.align.view.matrix_sheet', 'strategy.align.cov.direct', 'strategy.align.cov.indirect']
    for (const key of [...new Set([...used, ...families])]) {
      const entry = ALIGNMENT_TRANSLATIONS[key]
      if (entry) { expect(entry.EN).toBeTruthy(); expect(entry.AR).toMatch(/[؀-ۿ]/) } else expect(lang).toContain(`'${key}'`)
    }
  })
})
