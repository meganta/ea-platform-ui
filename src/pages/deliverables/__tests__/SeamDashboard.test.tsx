import * as fs from 'fs'
import * as path from 'path'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import SeamDashboard from '../SeamDashboard'
import EaDeliverablesPage from '../../EaDeliverablesPage'
import { DELIVERABLES_TRANSLATIONS } from '../deliverablesStrings'
import { SEAM_GAP_KINDS, SEAM_OUTCOMES } from '../seamStrings'

jest.mock('../../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: false }) }))
jest.mock('../../../contexts/AuthContext', () => ({ useAuth: () => ({ user: { role: 'ARCHITECT' } }) }))
jest.mock('../../../components/HelpTip', () => () => <span>?</span>)
jest.mock('../../../lib/api', () => ({ API_BASE: 'http://api', getToken: () => 'tok' }))

const check = (key: string, value: number | null, target: number, ratio: number | null) => ({ key, axis: 'AXIS_2', ar: 'ف', en: `Check ${key}`, route: '/meta-model', unit: 'COUNT', target, closeAr: 'س', closeEn: `Close ${key}`, value, ratio })
const axis = (code: string, no: number, achievement: number | null, extra: any = {}) => ({
  code, no, ar: 'محور', en: `Axis ${no}`, descAr: 'و', descEn: 'desc',
  documents: { score: 20, total: 9, uploaded: 2, approved: 0, outputs: [{ code: 'DGA-13', completeness: 100, approved: false, exists: true }, { code: 'DGA-01', completeness: null, approved: false, exists: false }] },
  tool: { score: 50, measured: 1, checks: [check('META_MODEL', 1, 1, 1), check('VIEWS', null, 24, null)] },
  achievement, gaps: [], ...extra,
})
const dashboard = {
  generatedAt: '2026-12-17T10:00:00Z',
  levels: [1, 2, 3, 4, 5].map(l => ({ level: l, from: l, to: l === 5 ? 5 : l + 0.8, durationAr: 'م', durationEn: `${l} y`, outcome: l === 1 ? 'REPORT' : 'CERTIFICATE', ar: 'م', en: `Level ${l} text` })),
  axes: [
    axis('AXIS_1', 1, 40),
    axis('AXIS_2', 2, 35, { gaps: [
      { kind: 'OUTPUT_MISSING', code: 'DGA-01', ar: 'ا', en: 'EA strategy' },
      { kind: 'TOOL_BELOW_TARGET', code: 'VIEWS', ar: 'م', en: 'Published views', value: 10, target: 24, unit: 'COUNT', route: '/ea-views', closeAr: 'ا', closeEn: 'Publish views per domain' },
    ] }),
    axis('AXIS_3', 3, null),
    axis('AXIS_4', 4, 80),
  ],
  summary: { overall: 52, weakest: 'AXIS_2' },
  axisCount: 4,
}
const ok = (body: any) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body), headers: { get: () => null } })
const route = (handlers: Record<string, () => any>) => jest.fn((url: string) => {
  const k = Object.keys(handlers).sort((a, b) => b.length - a.length).find(key => url.endsWith(key))
  return k ? handlers[k]() : ok({})
})

describe('SeamDashboard', () => {
  it('shows overall achievement, weakest axis, the five levels and each axis score', async () => {
    global.fetch = route({ '/ea-deliverables/outputs/seam': () => ok(dashboard) }) as any
    render(<SeamDashboard />)
    await waitFor(() => expect(screen.getByText('52%')).toBeInTheDocument())
    expect(screen.getByText('2. Axis 2')).toBeInTheDocument()
    for (const l of [1, 2, 3, 4, 5]) expect(screen.getByTestId(`level-${l}`)).toBeInTheDocument()
    expect(screen.getByText('seam.outcome.REPORT')).toBeInTheDocument()
    expect(screen.getByTestId('achievement-AXIS_1')).toHaveTextContent('40%')
    expect(screen.getByTestId('achievement-AXIS_3')).toHaveTextContent('—')
    expect((global.fetch as jest.Mock).mock.calls[0][0]).toBe('http://api/ea-deliverables/outputs/seam')
  })

  it('opens an axis: outputs, checks with not measured kept apart from zero, and gaps with where to close them', async () => {
    global.fetch = route({ '/ea-deliverables/outputs/seam': () => ok(dashboard) }) as any
    const onOpen = jest.fn()
    render(<SeamDashboard onOpenOutput={onOpen} />)
    await waitFor(() => expect(screen.getByTestId('axis-AXIS_2')).toBeInTheDocument())
    const card = screen.getByTestId('axis-AXIS_2')
    fireEvent.click(card.querySelector('button.dl-link')!)
    await waitFor(() => expect(screen.getByTestId('check-VIEWS')).toBeInTheDocument())
    expect(screen.getByTestId('check-VIEWS')).toHaveTextContent('seam.not_measured')
    expect(screen.getByTestId('check-META_MODEL')).toHaveTextContent('100%')
    expect(screen.getByText('Publish views per domain')).toBeInTheDocument()
    expect(screen.getByText('seam.go_to →').getAttribute('href')).toBe('/ea-views')
    fireEvent.click(screen.getByText('DGA-01 EA strategy'))
    expect(onOpen).toHaveBeenCalledWith('DGA-01')
  })

  it('shows the error when the measure cannot be loaded', async () => {
    global.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 500, json: () => Promise.resolve({ message: 'boom' }), headers: { get: () => null } })) as any
    render(<SeamDashboard />)
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('boom'))
  })

  it('is a tab of DGA Requirements and opens an output in the portfolio', async () => {
    const detail = { output: { code: 'DGA-01', no: 1, ar: 'ا', en: 'EA strategy', approval: 'EA_COMMITTEE', approvalLabel: { ar: 'ل', en: 'Committee' }, sources: [], sections: [] }, versions: [], gaps: [] }
    global.fetch = route({ '/ea-deliverables/outputs/seam': () => ok(dashboard), '/ea-deliverables/outputs/DGA-01': () => ok(detail), '/ea-deliverables/outputs': () => ok({ outputs: [], summary: { total: 0, approved: 0, notStarted: 0, inProgress: 0, averageCompleteness: null } }) }) as any
    render(<EaDeliverablesPage />)
    fireEvent.click(screen.getByText('dout.tab.seam'))
    await waitFor(() => expect(screen.getByTestId('axis-AXIS_2')).toBeInTheDocument())
    fireEvent.click(screen.getByTestId('axis-AXIS_2').querySelector('button.dl-link')!)
    fireEvent.click(await screen.findByText('DGA-01 EA strategy'))
    await waitFor(() => expect(screen.getAllByText('EA strategy').length).toBeGreaterThan(0))
    expect((global.fetch as jest.Mock).mock.calls.some(c => String(c[0]).endsWith('/outputs/DGA-01'))).toBe(true)
  })
})

describe('SEAM strings', () => {
  const has = (k: string) => { const v = DELIVERABLES_TRANSLATIONS[k]; return !!v && !!v.EN.trim() && /[؀-ۿ]/.test(v.AR) }
  it('every static key the dashboard uses has EN and Arabic', () => {
    const src = fs.readFileSync(path.resolve(__dirname, '../SeamDashboard.tsx'), 'utf8')
    const keys = Array.from(new Set(Array.from(src.matchAll(/['"`](seam\.[a-z_.]*)['"`]/g)).map(m => m[1]))).filter(k => !k.endsWith('.'))
    expect(keys.length).toBeGreaterThan(25)
    expect(keys.filter(k => !has(k))).toEqual([])
  })
  it('every dynamic family has EN and Arabic', () => {
    const keys = [...SEAM_OUTCOMES.map(k => `seam.outcome.${k}`), ...SEAM_GAP_KINDS.map(k => `seam.gap.${k}`), 'dout.tab.seam']
    expect(keys.filter(k => !has(k))).toEqual([])
  })
})
