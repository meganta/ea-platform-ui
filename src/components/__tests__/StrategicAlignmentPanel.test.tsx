import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import StrategicAlignmentPanel from '../StrategicAlignmentPanel'
import KpiMeasurementPanel from '../KpiMeasurementPanel'
import { resetSourceCatalogue } from '../KpiSourceEditor'
import { alignmentApi } from '../../lib/strategy-alignment'

jest.mock('../../lib/strategy-alignment', () => ({
  ...jest.requireActual('../../lib/strategy-alignment'),
  alignmentApi: { latest: jest.fn(), start: jest.fn(), importWorkbook: jest.fn(), decide: jest.fn(), addLink: jest.fn(), setValue: jest.fn(), export: jest.fn(), units: jest.fn(), kpis: jest.fn(), tracking: jest.fn(), measure: jest.fn(), comment: jest.fn(), addEvidenceLink: jest.fn(), addEvidenceFile: jest.fn(), downloadEvidence: jest.fn(), removeEvidence: jest.fn(), report: jest.fn(), exportReport: jest.fn(), setStrategyType: jest.fn(), reportTemplate: jest.fn(), uploadReportTemplate: jest.fn(), removeReportTemplate: jest.fn(), downloadReportTemplate: jest.fn(), exportReportDeck: jest.fn(), sources: jest.fn(), confirmCalculation: jest.fn() },
}))
const api = alignmentApi as jest.Mocked<typeof alignmentApi>
const t = (key: string) => key

const node = (level: string, title: string, extra: any = {}) => ({ key: `${level}:${title.toLowerCase()}`, id: title, level, title, source: { kind: 'STRATEGY_FACT' }, ...extra })
const ready: any = {
  run: { id: 'run1', status: 'READY', trigger: 'MANUAL', sources: { DIGITAL: { kind: 'STRATEGY', strategyName: 'Digital Strategy 2030', provisional: true }, BUSINESS: { kind: 'REPOSITORY' } }, summary: { kept: 2, flagged: 1, added: 3, rejectedKept: 0 }, warnings: ['No EA operating model is analysed.'], createdAt: '' },
  nodes: [node('BUSINESS_GOAL', 'Grow employment'), node('DT_GOAL', 'Digital services'), node('EA_GOAL', 'Integrated architecture'), node('EA_KPI', 'Reuse rate', { formula: 'reused / built' }), node('DT_INITIATIVE', 'Portal 2.0')],
  links: [
    { id: 'l1', fromKey: 'DT_GOAL:digital services', toKey: 'BUSINESS_GOAL:grow employment', fromLevel: 'DT_GOAL', toLevel: 'BUSINESS_GOAL', rationale: 'Digital services grow employment.', confidence: 0.82, status: 'PROPOSED' },
    { id: 'l2', fromKey: 'EA_GOAL:old goal', toKey: 'DT_GOAL:digital services', fromLevel: 'EA_GOAL', toLevel: 'DT_GOAL', rationale: 'earlier', confidence: 1, status: 'FLAGGED', flagReason: 'FROM_REMOVED', fromTitle: 'Old goal' },
  ],
  gaps: [{ code: 'GOAL_WITHOUT_KPI', key: 'BUSINESS_GOAL:grow employment', level: 'BUSINESS_GOAL', title: 'Grow employment' }],
  rows: [{ BUSINESS_GOAL: 'Grow employment', DT_GOAL: 'Digital services' }],
  results: [{ nodeKey: 'EA_KPI:reuse rate', period: 'Q1', value: '40' }], year: 2026,
}
beforeEach(() => { jest.clearAllMocks(); api.latest.mockResolvedValue(ready); api.decide.mockResolvedValue({}); api.addLink.mockResolvedValue({}); api.setValue.mockResolvedValue({}); api.start.mockResolvedValue({ id: 'r2', status: 'QUEUED' }); api.reportTemplate.mockResolvedValue({ template: null }) })

describe('Strategic alignment panel', () => {
  it('invites preparing the alignment when there is none', async () => {
    api.latest.mockResolvedValue({ run: null })
    render(<StrategicAlignmentPanel t={t} canPrepare canReview />)
    expect(await screen.findByText('strategy.align.empty')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'strategy.align.prepare' }))
    await waitFor(() => expect(api.start).toHaveBeenCalled())
  })

  it('shows where each level came from, the carried-over decisions and the matrix', async () => {
    render(<StrategicAlignmentPanel t={t} canPrepare canReview />)
    expect(await screen.findByText('Digital Strategy 2030')).toBeInTheDocument()
    expect(screen.getByText('strategy.align.provisional')).toBeInTheDocument()
    expect(screen.getByText('strategy.align.source.repository')).toBeInTheDocument()
    expect(screen.getByText('strategy.align.carried')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'strategy.align.view.matrix_sheet' }))
    expect(screen.getByRole('columnheader', { name: 'strategy.align.level.OP_KPI' })).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'Grow employment' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'strategy.align.export' })).toBeInTheDocument()
  })

  it('lets people confirm a proposed link and explains a flagged one', async () => {
    render(<StrategicAlignmentPanel t={t} canPrepare canReview />)
    fireEvent.click(await screen.findByRole('button', { name: /strategy.align.view.links/ }))
    const proposed = screen.getByTestId('link-l1')
    expect(proposed).toHaveTextContent('82%')
    fireEvent.click(within(proposed).getByRole('button', { name: 'strategy.align.confirm' }))
    await waitFor(() => expect(api.decide).toHaveBeenCalledWith('l1', 'CONFIRMED'))
    expect(screen.getByTestId('link-l2')).toHaveTextContent('strategy.align.flag.FROM_REMOVED')
    expect(screen.getByTestId('link-l2')).toHaveTextContent('Old goal')
  })

  it('adds a link only between elements that may serve each other', async () => {
    render(<StrategicAlignmentPanel t={t} canPrepare canReview />)
    fireEvent.click(await screen.findByRole('button', { name: /strategy.align.view.links/ }))
    fireEvent.change(screen.getByLabelText('strategy.align.add_from'), { target: { value: 'EA_GOAL:integrated architecture' } })
    const to = screen.getByLabelText('strategy.align.add_to') as HTMLSelectElement
    expect(Array.from(to.options).map(o => o.value)).toEqual(['', 'DT_GOAL:digital services'])
    fireEvent.change(to, { target: { value: 'DT_GOAL:digital services' } })
    fireEvent.click(screen.getByRole('button', { name: 'strategy.align.add_button' }))
    await waitFor(() => expect(api.addLink).toHaveBeenCalledWith('EA_GOAL:integrated architecture', 'DT_GOAL:digital services', undefined))
  })

  it('lists gaps and saves strategic KPI results and initiative progress', async () => {
    render(<StrategicAlignmentPanel t={t} canPrepare canReview />)
    fireEvent.click(await screen.findByRole('button', { name: /strategy.align.view.gaps/ }))
    expect(screen.getByText(/strategy.align.gap.GOAL_WITHOUT_KPI/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'strategy.align.view.results' }))
    expect(screen.getByLabelText('Reuse rate strategy.align.period.Q1')).toHaveValue('40')
    expect(screen.getByLabelText('Reuse rate strategy.align.period.FORMULA')).toHaveValue('reused / built')
    const q2 = screen.getByLabelText('Reuse rate strategy.align.period.Q2')
    fireEvent.change(q2, { target: { value: '55' } }); fireEvent.blur(q2)
    await waitFor(() => expect(api.setValue).toHaveBeenCalledWith('EA_KPI:reuse rate', expect.any(Number), 'Q2', '55'))
    const progress = screen.getByLabelText('Portal 2.0 strategy.align.period.PROGRESS')
    fireEvent.change(progress, { target: { value: '60' } }); fireEvent.blur(progress)
    await waitFor(() => expect(api.setValue).toHaveBeenCalledWith('DT_INITIATIVE:portal 2.0', expect.any(Number), 'PROGRESS', '60'))
  })

  it('follows a run in progress and offers nothing to change while it runs', async () => {
    jest.useFakeTimers()
    api.latest.mockResolvedValueOnce({ run: { ...ready.run, status: 'PROCESSING' } }).mockResolvedValue(ready)
    render(<StrategicAlignmentPanel t={t} canPrepare canReview={false} />)
    expect(await screen.findByText('strategy.align.working')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'strategy.align.regenerate' })).toBeDisabled()
    await act(async () => { jest.advanceTimersByTime(5000) })
    jest.useRealTimers()
    expect(await screen.findByText('Digital Strategy 2030')).toBeInTheDocument()
  })
})

describe('KPI measurement panel', () => {
  const kpi = (id: string, extra: any = {}) => ({ id, name: `KPI ${id}`, formula: 'a / b', polarity: 'Ascending', repositoryFrequency: 'PerQuarter', frequency: 'QUARTERLY', reported: true, target: '80', unit: '%', measures: { Q1: { value: '70' } }, schedule: [{ period: 'Q1', dueDate: '2026-03-31', status: 'RECORDED' }, { period: 'Q2', dueDate: '2026-06-30', status: 'OVERDUE' }, { period: 'Q3', dueDate: '2026-09-30', status: 'DUE' }, { period: 'Q4', dueDate: '2026-12-31', status: 'UPCOMING' }], ...extra })
  beforeEach(() => {
    api.units.mockResolvedValue([{ id: 'ea', name: 'Enterprise Architecture - إدارة البنية المؤسسية', kpis: 2, enterpriseArchitecture: true }, { id: 'cloud', name: 'Cloud', kpis: 1, enterpriseArchitecture: false }])
    api.kpis.mockResolvedValue([kpi('k1'), kpi('k2', { reported: false, frequency: 'ANNUAL', schedule: [{ period: 'Y', dueDate: '2026-12-31', status: 'UPCOMING' }], measures: {} })] as any)
    api.measure.mockResolvedValue({}); api.tracking.mockResolvedValue({})
  })

  it('opens on the EA department\'s KPIs with what is due and overdue', async () => {
    render(<KpiMeasurementPanel t={t} canEdit />)
    expect(await screen.findByTestId('kpi-k1')).toHaveTextContent('a / b')
    expect(api.kpis).toHaveBeenCalledWith('ea', expect.any(Number))
    expect(screen.getByText('strategy.kpi.due_count').previousSibling).toHaveTextContent('1')
    expect(screen.getByText('strategy.kpi.overdue_count').previousSibling).toHaveTextContent('1')
    expect(screen.getByText('strategy.kpi.reported_count').previousSibling).toHaveTextContent('1')
  })

  it('records a period measure and a monthly one, and changes what is reported', async () => {
    render(<KpiMeasurementPanel t={t} canEdit />)
    const q2 = await screen.findByLabelText('KPI k1 strategy.align.period.Q2')
    fireEvent.change(q2, { target: { value: '78' } }); fireEvent.blur(q2)
    await waitFor(() => expect(api.measure).toHaveBeenCalledWith('k1', expect.any(Number), 'Q2', '78'))
    fireEvent.click(within(screen.getByTestId('kpi-k1')).getByRole('button', { name: 'strategy.kpi.monthly' }))
    const may = screen.getByLabelText('KPI k1 strategy.align.period.M05')
    fireEvent.change(may, { target: { value: '76' } }); fireEvent.blur(may)
    await waitFor(() => expect(api.measure).toHaveBeenCalledWith('k1', expect.any(Number), 'M05', '76'))
    fireEvent.click(within(screen.getByTestId('kpi-k2')).getByRole('checkbox'))
    await waitFor(() => expect(api.tracking).toHaveBeenCalledWith('k2', { reported: true }))
  })

  it('shows a period report and exports it', async () => {
    api.report.mockResolvedValue({ year: 2026, period: 'Q1', measured: 1, missing: 0, rows: [{ id: 'k1', name: 'KPI k1', formula: '', frequency: 'QUARTERLY', target: '80', unit: '%', value: '70', derived: false, previous: '', trend: '', onTarget: false, status: 'MEASURED' }] })
    render(<KpiMeasurementPanel t={t} canEdit />)
    await screen.findByTestId('kpi-k1')
    fireEvent.change(screen.getByLabelText('strategy.kpi.period'), { target: { value: 'Q1' } })
    fireEvent.click(screen.getByRole('button', { name: 'strategy.kpi.show_report' }))
    expect(await screen.findByText('strategy.kpi.report_summary')).toBeInTheDocument()
    expect(screen.getByText('strategy.kpi.off_target')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'strategy.kpi.export_report' }))
    await waitFor(() => expect(api.exportReport).toHaveBeenCalledWith('ea', expect.any(Number), 'Q1'))
  })

  describe('PowerPoint report from the organization\'s template', () => {
    const tpl = { fileName: 'KPI report.pptx', size: 10, uploadedAt: '2026-12-16T10:00:00Z', check: { ok: true, slides: 5, summarySlots: 17, detailSlide: true, language: 'AR' as const, problems: [] } }

    it('asks for a template before a PowerPoint report can be downloaded, and uploads one', async () => {
      api.uploadReportTemplate.mockResolvedValue({ template: tpl })
      render(<KpiMeasurementPanel t={t} canEdit />)
      expect(await screen.findByText('strategy.kpi.tpl.none')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'strategy.kpi.export_deck' })).toBeDisabled()
      const file = new File(['x'], 'KPI report.pptx')
      fireEvent.change(screen.getByLabelText('strategy.kpi.tpl.file'), { target: { files: [file] } })
      await waitFor(() => expect(api.uploadReportTemplate).toHaveBeenCalledWith(file))
      expect(await screen.findByText('strategy.kpi.tpl.current')).toBeInTheDocument()
    })

    it('downloads the period report in the template, only for a quarter, half year or year', async () => {
      api.reportTemplate.mockResolvedValue({ template: tpl })
      render(<KpiMeasurementPanel t={t} canEdit />)
      await screen.findByText('strategy.kpi.tpl.current')
      fireEvent.change(screen.getByLabelText('strategy.kpi.period'), { target: { value: 'M03' } })
      expect(screen.getByRole('button', { name: 'strategy.kpi.export_deck' })).toBeDisabled()
      fireEvent.change(screen.getByLabelText('strategy.kpi.period'), { target: { value: 'Q4' } })
      fireEvent.click(screen.getByRole('button', { name: 'strategy.kpi.export_deck' }))
      await waitFor(() => expect(api.exportReportDeck).toHaveBeenCalledWith('ea', expect.any(Number), 'Q4'))
      fireEvent.click(screen.getByRole('button', { name: 'strategy.kpi.tpl.download' }))
      await waitFor(() => expect(api.downloadReportTemplate).toHaveBeenCalledWith('KPI report.pptx'))
    })

    it('shows the server\'s refusal and removes a template after confirmation', async () => {
      api.reportTemplate.mockResolvedValue({ template: tpl })
      api.uploadReportTemplate.mockRejectedValue(new Error('The template cannot be used: No slide holds {{KPI.code}}'))
      api.removeReportTemplate.mockResolvedValue({ removed: true })
      jest.spyOn(window, 'confirm').mockReturnValue(true)
      render(<KpiMeasurementPanel t={t} canEdit />)
      await screen.findByText('strategy.kpi.tpl.current')
      fireEvent.change(screen.getByLabelText('strategy.kpi.tpl.file'), { target: { files: [new File(['x'], 'bad.pptx')] } })
      expect(await screen.findByRole('alert')).toHaveTextContent('No slide holds')
      fireEvent.click(screen.getByRole('button', { name: 'strategy.kpi.tpl.remove' }))
      await waitFor(() => expect(api.removeReportTemplate).toHaveBeenCalled())
      expect(await screen.findByText('strategy.kpi.tpl.none')).toBeInTheDocument()
    })

    it('lets a reader without review rights download but not change the template', async () => {
      api.reportTemplate.mockResolvedValue({ template: tpl })
      render(<KpiMeasurementPanel t={t} canEdit={false} />)
      await screen.findByText('strategy.kpi.tpl.current')
      expect(screen.queryByRole('button', { name: 'strategy.kpi.tpl.replace' })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'strategy.kpi.tpl.remove' })).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'strategy.kpi.tpl.download' })).toBeInTheDocument()
    })
  })

  it('is read-only without review rights', async () => {
    render(<KpiMeasurementPanel t={t} canEdit={false} />)
    expect(await screen.findByLabelText('KPI k1 strategy.align.period.Q2')).toBeDisabled()
  })

  describe('comment and evidence', () => {
    const withEvidence = () => api.kpis.mockResolvedValue([kpi('k1', { measures: { Q1: { value: '70', note: 'Two reviews late', evidence: [{ id: 'e1', kind: 'LINK', url: 'https://intranet.example/log' }, { id: 'e2', kind: 'FILE', fileName: 'minutes.pdf', size: 10 }] } } })] as any)
    beforeEach(() => { api.comment.mockResolvedValue({}); api.addEvidenceLink.mockResolvedValue({} as any); api.addEvidenceFile.mockResolvedValue({} as any); api.removeEvidence.mockResolvedValue({}); api.downloadEvidence.mockResolvedValue(undefined) })

    it('shows how much is attached to a measure and opens its comment and evidence', async () => {
      withEvidence()
      render(<KpiMeasurementPanel t={t} canEdit />)
      const row = await screen.findByTestId('kpi-k1')
      const buttons = within(row).getAllByTitle('strategy.kpi.evidence.title')
      expect(buttons[0]).toHaveTextContent('3')
      fireEvent.click(buttons[0])
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByLabelText('strategy.kpi.evidence.comment')).toHaveValue('Two reviews late')
      expect(within(dialog).getByRole('link', { name: 'https://intranet.example/log' })).toHaveAttribute('rel', 'noopener noreferrer')
      fireEvent.click(within(dialog).getByRole('button', { name: 'minutes.pdf' }))
      await waitFor(() => expect(api.downloadEvidence).toHaveBeenCalledWith('k1', expect.any(Number), 'Q1', expect.objectContaining({ id: 'e2' })))
      const remove = within(dialog).getByRole('button', { name: 'strategy.kpi.evidence.remove https://intranet.example/log' })
      await waitFor(() => expect(remove).not.toBeDisabled())
      fireEvent.click(remove)
      await waitFor(() => expect(api.removeEvidence).toHaveBeenCalledWith('k1', expect.any(Number), 'Q1', 'e1'))
    })

    it('saves a comment, adds a link (web addresses only) and uploads a file', async () => {
      render(<KpiMeasurementPanel t={t} canEdit />)
      const row = await screen.findByTestId('kpi-k1')
      fireEvent.click(within(row).getAllByTitle('strategy.kpi.evidence.title')[1])
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByText('strategy.kpi.evidence.none')).toBeInTheDocument()
      fireEvent.change(within(dialog).getByLabelText('strategy.kpi.evidence.comment'), { target: { value: 'Collected from the tracker' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'strategy.kpi.evidence.save_comment' }))
      await waitFor(() => expect(api.comment).toHaveBeenCalledWith('k1', expect.any(Number), 'Q2', 'Collected from the tracker'))
      const url = within(dialog).getByLabelText('strategy.kpi.evidence.link')
      fireEvent.change(url, { target: { value: 'javascript:alert(1)' } })
      expect(within(dialog).getByRole('button', { name: 'strategy.kpi.evidence.add_link' })).toBeDisabled()
      expect(within(dialog).getByText('strategy.kpi.evidence.link_invalid')).toBeInTheDocument()
      fireEvent.change(url, { target: { value: 'https://example.org/q2' } })
      fireEvent.click(within(dialog).getByRole('button', { name: 'strategy.kpi.evidence.add_link' }))
      await waitFor(() => expect(api.addEvidenceLink).toHaveBeenCalledWith('k1', expect.any(Number), 'Q2', 'https://example.org/q2'))
      const file = new File(['x'], 'proof.xlsx')
      fireEvent.change(within(dialog).getByLabelText('strategy.kpi.evidence.file'), { target: { files: [file] } })
      await waitFor(() => expect(api.addEvidenceFile).toHaveBeenCalledWith('k1', expect.any(Number), 'Q2', file))
      fireEvent.keyDown(dialog, { key: 'Escape' })
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    })

    it('lets readers see evidence but not change it', async () => {
      withEvidence()
      render(<KpiMeasurementPanel t={t} canEdit={false} />)
      const row = await screen.findByTestId('kpi-k1')
      expect(within(row).getAllByTitle('strategy.kpi.evidence.title')).toHaveLength(1)
      fireEvent.click(within(row).getByTitle('strategy.kpi.evidence.title'))
      const dialog = await screen.findByRole('dialog')
      expect(within(dialog).getByLabelText('strategy.kpi.evidence.comment')).toBeDisabled()
      expect(within(dialog).queryByRole('button', { name: /strategy.kpi.evidence.remove/ })).toBeNull()
      expect(within(dialog).queryByLabelText('strategy.kpi.evidence.link')).toBeNull()
    })

    it('shows comments and evidence in the period report', async () => {
      api.report.mockResolvedValue({ year: 2026, period: 'Q1', measured: 1, missing: 0, rows: [{ id: 'k1', name: 'KPI k1', formula: '', frequency: 'QUARTERLY', target: '80', unit: '%', value: '70', derived: false, previous: '', trend: '', onTarget: false, status: 'MEASURED',
        comments: [{ period: 'Q1', text: 'Two reviews late' }, { period: 'M02', text: 'Feb dip' }], evidence: [{ id: 'e1', period: 'Q1', kind: 'LINK', name: 'https://intranet.example/log', url: 'https://intranet.example/log' }, { id: 'e2', period: 'Q1', kind: 'FILE', name: 'minutes.pdf' }] }] })
      render(<KpiMeasurementPanel t={t} canEdit />)
      await screen.findByTestId('kpi-k1')
      fireEvent.change(screen.getByLabelText('strategy.kpi.period'), { target: { value: 'Q1' } })
      fireEvent.click(screen.getByRole('button', { name: 'strategy.kpi.show_report' }))
      expect(await screen.findByText('Two reviews late')).toBeInTheDocument()
      expect(screen.getByText('Feb dip').firstChild).toHaveTextContent('strategy.align.period.M02')
      expect(screen.getByRole('link', { name: 'https://intranet.example/log' })).toHaveAttribute('target', '_blank')
      fireEvent.click(screen.getByRole('button', { name: 'minutes.pdf' }))
      await waitFor(() => expect(api.downloadEvidence).toHaveBeenCalledWith('k1', 2026, 'Q1', expect.objectContaining({ id: 'e2' })))
    })
  })
})

describe('KPIs calculated from records', () => {
  const calcKpi = (extra: any = {}) => ({ id: 'k1', name: 'Requests on time', formula: '', polarity: '', repositoryFrequency: 'PerQuarter', frequency: 'QUARTERLY', reported: true, target: '90', unit: '%', measures: {},
    schedule: [{ period: 'Q3', dueDate: '2026-09-30', status: 'OVERDUE' }], source: { code: 'EAS_ON_TIME_PCT', scope: 'S02', basis: 'PERIOD' },
    calculated: { Q3: { value: '66.7%', explanationEn: '2 of 3 requests were on time', explanationAr: 'طلبان من 3 في وقتها', records: 3 } }, ...extra })
  const CATALOGUE = {
    sources: [{ code: 'EAS_ON_TIME_PCT', nameEn: 'EA requests completed on time', nameAr: 'نسبة', unit: '%', scope: 'SERVICE', module: 'EA_SERVICES' }, { code: 'FV_COST_AVOIDANCE', nameEn: 'Cost avoidance achieved (SAR)', nameAr: 'تجنب', unit: 'SAR', scope: null, module: 'FINANCIAL_VALUE' }],
    services: [{ code: 'S02', nameEn: 'Solution compliance', nameAr: 'امتثال' }], reviewTypes: ['RFP', 'HLD'], bases: ['PERIOD', 'YEAR_TO_DATE'],
  }
  beforeEach(() => {
    resetSourceCatalogue()
    api.units.mockResolvedValue([{ id: 'ea', name: 'Enterprise Architecture', kpis: 1, enterpriseArchitecture: true }])
    api.sources.mockResolvedValue(CATALOGUE); api.tracking.mockResolvedValue({}); api.confirmCalculation.mockResolvedValue({ recorded: true })
  })

  it('shows where the KPI is calculated from and what the records give, and records it on Use', async () => {
    api.kpis.mockResolvedValue([calcKpi()] as any)
    render(<KpiMeasurementPanel t={t} canEdit />)
    const row = await screen.findByTestId('kpi-k1')
    expect(await within(row).findByText(/نسبة \(S02 · امتثال\)/)).toBeInTheDocument()
    expect(within(row).getByText('strategy.kpi.src.records_give')).toBeInTheDocument()
    expect(within(row).getByText('strategy.kpi.src.records_give').closest('.kpi-calculated')).toHaveAttribute('title', 'طلبان من 3 في وقتها')
    fireEvent.click(within(row).getByRole('button', { name: 'strategy.kpi.src.use_label' }))
    await waitFor(() => expect(api.confirmCalculation).toHaveBeenCalledWith('k1', expect.any(Number), 'Q3'))
    await waitFor(() => expect(api.kpis).toHaveBeenCalledTimes(2))
  })

  it('sets a KPI to be calculated from records, and back to entered by hand', async () => {
    api.kpis.mockResolvedValue([calcKpi({ source: null, calculated: {} })] as any)
    render(<KpiMeasurementPanel t={t} canEdit />)
    const row = await screen.findByTestId('kpi-k1')
    expect(within(row).queryByText('strategy.kpi.src.records_give')).toBeNull()
    fireEvent.click(within(row).getByRole('button', { name: 'strategy.kpi.src.set' }))
    fireEvent.change(await within(row).findByRole('combobox', { name: /strategy.kpi.src.source/ }), { target: { value: 'EAS_ON_TIME_PCT' } })
    fireEvent.change(within(row).getByLabelText('strategy.kpi.src.service'), { target: { value: 'S02' } })
    fireEvent.change(within(row).getByLabelText('strategy.kpi.src.basis'), { target: { value: 'YEAR_TO_DATE' } })
    fireEvent.click(within(row).getByRole('button', { name: 'strategy.kpi.src.save' }))
    await waitFor(() => expect(api.tracking).toHaveBeenCalledWith('k1', { source: { code: 'EAS_ON_TIME_PCT', scope: 'S02', basis: 'YEAR_TO_DATE' } }))
    fireEvent.click(within(row).getByRole('button', { name: 'strategy.kpi.src.set' }))
    fireEvent.change(await within(row).findByRole('combobox', { name: /strategy.kpi.src.source/ }), { target: { value: '' } })
    fireEvent.click(within(row).getByRole('button', { name: 'strategy.kpi.src.save' }))
    await waitFor(() => expect(api.tracking).toHaveBeenCalledWith('k1', { source: null }))
  })

  it('is read only without the review right: no source change, no Use', async () => {
    api.kpis.mockResolvedValue([calcKpi()] as any)
    render(<KpiMeasurementPanel t={t} canEdit={false} />)
    const row = await screen.findByTestId('kpi-k1')
    expect(within(row).getByText('strategy.kpi.src.records_give')).toBeInTheDocument()
    expect(within(row).queryByRole('button', { name: /strategy\.kpi\.src\.(use_label|change|set)/ })).toBeNull()
  })
})
