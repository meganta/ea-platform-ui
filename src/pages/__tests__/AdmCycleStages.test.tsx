import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { FutureTab, RequirementsTab, requirementRows } from '../admcycles/ContentTabs'
import { AC_TRANSLATIONS, AC_DYNAMIC_KEYS } from '../admcycles/admCyclesStrings'

jest.mock('../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: false }) }))
jest.mock('../../components/HelpTip', () => () => <span>?</span>)
jest.mock('../../lib/api', () => ({ API_BASE: 'http://api', getToken: () => 'tok' }))

const mockSave = jest.fn()
const mockLinked = jest.fn()
const mockCandidates = jest.fn()
jest.mock('../admcycles/admCyclesApi', () => {
  const real = jest.requireActual('../admcycles/admCyclesApi')
  return { ...real, admApi: { ...real.admApi, saveSection: (...a: unknown[]) => mockSave(...a), serviceRequests: (...a: unknown[]) => mockLinked(...a), serviceRequestCandidates: (...a: unknown[]) => mockCandidates(...a) } }
})

const charter = { overview: '', businessNeed: '', objective: '', justification: '', expectedOutputs: [], horizontalScope: [], capabilities: [], viewpoints: [], requirements: ['REQ-01 Automate EA services', 'REQ-02 Data catalogue'], stakeholders: [], committee: [], timeline: [], workPlan: '', communicationPlan: '' }
const dom = { components: [], observations: ['No integration platform'], recommendations: [{ title: 'Adopt ESB' }], principles: [], futureDirections: ['API-first integration'], targetDesign: '', addedComponents: [], integration: [] }
const req = (id: string, number: string) => ({ id, number, title: `Request ${number}`, status: 'DONE', statusCategory: 'DONE', statusNameAr: '', statusNameEn: 'Done', serviceCode: 'S06', serviceNameAr: '', serviceNameEn: 'ADM cycle', createdAt: '2026-01-01', completedAt: null })
const cycle = (over: any = {}) => ({
  id: 'c1', name: 'Digital cycle', code: '2026-01', status: 'COMPLETED', domains: ['APPLICATION'], stages: ['1', '3', '7'], canEdit: true,
  content: { charter, dataCollection: [], domains: { APPLICATION: dom }, trends: [], emergingTech: [{ technology: 'AI', useCase: 'Chat', assessment: 'Pilot' }], gaps: [], initiatives: [], prioritisation: '', changeImpact: [], kpis: [], feedback: { buildingBlocks: [], attributes: [], viewpoints: [] },
    requirementStatus: [{ requirement: 'REQ-01 Automate EA services', status: 'MET', requestIds: ['r1'], note: 'Delivered' }] },
  ...over,
}) as any
const props = (c: any) => ({ cycle: c, canEdit: c.status !== 'COMPLETED' && c.canEdit, save: jest.fn(), t: (k: string) => k, go: jest.fn() })

beforeEach(() => {
  mockSave.mockReset().mockResolvedValue({ saved: true })
  mockLinked.mockReset().mockResolvedValue([req('r1', 'EAS-2026-0395')])
  mockCandidates.mockReset().mockResolvedValue([req('r2', 'EAS-2026-0397')])
})

describe('Stage 3 - future trends in the DGA steps', () => {
  it('shows the three steps: current state results per domain, benchmark, future design directions', () => {
    const p = props(cycle())
    render(<FutureTab {...p} />)
    expect(screen.getByText('ac.step.3.1')).toBeInTheDocument()
    expect(screen.getByText('ac.step.3.2')).toBeInTheDocument()
    expect(screen.getByText('ac.step.3.3')).toBeInTheDocument()
    expect(screen.getByText('API-first integration')).toBeInTheDocument()
    fireEvent.click(screen.getByText('ac.step.open_domain'))
    expect(p.go).toHaveBeenCalledWith('domains', { domain: 'APPLICATION' })
  })
})

describe('Stage 7 - EA requirements management', () => {
  it('builds rows from the charter, keeping tracked ones the charter no longer lists', () => {
    const rows = requirementRows(['A', 'B'], [{ requirement: 'B', status: 'MET', requestIds: [], note: '' }, { requirement: 'Old', status: 'CHANGED', requestIds: [], note: '' }])
    expect(rows.map(r => [r.requirement, r.status])).toEqual([['A', ''], ['B', 'MET'], ['Old', 'CHANGED']])
  })

  it('lists approved requirements and their status with tracker requests, editable on a completed cycle', async () => {
    render(<RequirementsTab {...props(cycle())} />)
    expect(screen.getByText('ac.step.7.1')).toBeInTheDocument()
    expect(screen.getByText('ac.rs.closed_note')).toBeInTheDocument()
    expect(await screen.findByText('EAS-2026-0395')).toBeInTheDocument()
    // link a request to REQ-02 and set its status
    fireEvent.change(screen.getByLabelText('ac.rs.status', { selector: '#rs-st-1' }), { target: { value: 'IN_PROGRESS' } })
    fireEvent.click(screen.getAllByText('ac.rs.add_request')[1])
    fireEvent.change(screen.getByLabelText('ac.rs.search'), { target: { value: '0397' } })
    fireEvent.click(await screen.findByText('EAS-2026-0397'))
    fireEvent.click(screen.getAllByText('ac.save')[0])
    await waitFor(() => expect(mockSave).toHaveBeenCalled())
    expect(mockSave).toHaveBeenCalledWith('c1', 'requirementStatus', [
      { requirement: 'REQ-01 Automate EA services', status: 'MET', requestIds: ['r1'], note: 'Delivered' },
      { requirement: 'REQ-02 Data catalogue', status: 'IN_PROGRESS', requestIds: ['r2'], note: '' },
    ])
  })

  it('is read only for a reader without edit rights', async () => {
    render(<RequirementsTab {...props(cycle({ canEdit: false }))} />)
    expect(await screen.findByText('EAS-2026-0395')).toBeInTheDocument()
    expect(screen.getByText('ac.rs.st.MET')).toBeInTheDocument()
    expect(screen.queryByText('ac.rs.add_request')).not.toBeInTheDocument()
  })

  it('has English and Arabic text for every stage 3 / 7 key', () => {
    const keys = [...Object.keys(AC_TRANSLATIONS).filter(k => k.startsWith('ac.step') || k.startsWith('ac.rs.')), ...AC_DYNAMIC_KEYS.filter(k => k.startsWith('ac.rs.'))]
    expect(keys.length).toBeGreaterThan(20)
    for (const k of keys) { expect(AC_TRANSLATIONS[k]?.EN).toBeTruthy(); expect(AC_TRANSLATIONS[k]?.AR).toBeTruthy() }
  })
})
