import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import ChangeFootprint, { itemHref } from '../ChangeFootprint'

jest.mock('../../../contexts/LangContext', () => ({ useLang: () => ({ t: (k: string) => k, isAR: false }) }))
jest.mock('../../../components/HelpTip', () => () => <span>?</span>)
jest.mock('../../../lib/api', () => ({ API_BASE: 'http://api', getToken: () => 'tok' }))

const step = (key: string, status: string, over: any = {}) => ({ key, status, done: status === 'DONE' ? 1 : 0, total: 1, items: [], notApplicable: null, ...over })
const fp = (over: any = {}) => ({
  requestId: 'r1', number: 'EAS-2026-0001', canEdit: true,
  see: { REPOSITORY_OBJECT: true, EA_VIEW: true, DESIGN_REVIEW: true, FINANCIAL_OPPORTUNITY: false, WORK_PACKAGE: true },
  steps: [], domains: ['APPLICATION'], applicable: 10, complete: 2, finished: false,
  results: [
    step('OBJECTS', 'DONE', { items: [{ id: 'a1', name: 'HR System', status: 'ACTIVE', detail: 'Application · APPLICATION', linkId: 'l1' }] }),
    step('BASELINE_VIEW', 'MISSING'),
    step('ASSESSMENT', 'MISSING'),
    step('HEALTH', 'MISSING', { done: 0, total: 1, items: [{ id: 'APPLICATION', name: 'APPLICATION', status: 'NOT_SAVED' }] }),
    step('PLAN', 'MISSING'), step('REFERENCE', 'DONE', { items: [{ id: 'a1', name: 'HR System', status: 'TRACED' }] }), step('ADM_CYCLE', 'MISSING'),
    step('AFTER_VIEW', 'WAITING'),
    step('SAVINGS', 'NOT_APPLICABLE', { notApplicable: { reason: 'No cost effect', by: 'u', at: 'x' } }),
    step('CLOSED', 'WAITING'),
  ],
  ...over,
})

const ok = (body: any) => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(body) })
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
const stepRow = (key: string) => screen.getByText(`es.fp.step.${key}`).closest('li') as HTMLElement

describe('ChangeFootprint', () => {
  it('shows each step with its status, linked records and progress', async () => {
    api({ 'GET /ea-services/requests/r1/footprint': () => ok(fp()) })
    render(<ChangeFootprint requestId="r1" />)
    expect(await screen.findByText('es.fp.progress')).toBeInTheDocument()
    expect(within(stepRow('OBJECTS')).getByText('es.fp.status.DONE')).toBeInTheDocument()
    expect(within(stepRow('OBJECTS')).getByRole('link', { name: 'HR System' })).toHaveAttribute('href', '/repository?asset=a1')
    expect(within(stepRow('HEALTH')).getByText(/NOT_SAVED/)).toBeInTheDocument()
    expect(within(stepRow('HEALTH')).getByRole('link', { name: 'es.fp.open.HEALTH' })).toHaveAttribute('href', '/architecture-health')
    expect(within(stepRow('SAVINGS')).getByText('es.fp.na_reason')).toBeInTheDocument()
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
  })

  it('links a record found by search, then reloads', async () => {
    const fetch = api({
      'GET /ea-services/requests/r1/footprint': () => ok(fp()),
      'GET /ea-services/requests/r1/link-candidates': () => ok([{ id: 'v1', name: 'Applications landscape', detail: 'CURRENT', status: null }]),
      'POST /ea-services/requests/r1/links': () => ok({ id: 'l9' }),
    })
    render(<ChangeFootprint requestId="r1" />)
    await screen.findByText('es.fp.progress')
    fireEvent.click(within(stepRow('BASELINE_VIEW')).getByRole('button', { name: 'es.fp.link.BASELINE_VIEW' }))
    fireEvent.change(screen.getByLabelText('es.fp.search.EA_VIEW'), { target: { value: 'app' } })
    fireEvent.click(await screen.findByRole('button', { name: 'Applications landscape' }))
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('http://api/ea-services/requests/r1/links', expect.objectContaining({ method: 'POST', body: JSON.stringify({ kind: 'EA_VIEW', refId: 'v1', role: 'BASELINE' }) })))
    await waitFor(() => expect(fetch.mock.calls.filter(c => String(c[0]).endsWith('/footprint')).length).toBe(2))
    expect(fetch.mock.calls.find(c => String(c[0]).includes('link-candidates'))![0]).toContain('kind=EA_VIEW')
  })

  it('removes a link and marks a step not applicable with a reason', async () => {
    const fetch = api({
      'GET /ea-services/requests/r1/footprint': () => ok(fp()),
      'DELETE /ea-services/requests/r1/links/l1': () => ok({ removed: true }),
      'PUT /ea-services/requests/r1/footprint/ADM_CYCLE': () => ok(fp({ results: fp().results.map((r: any) => r.key === 'ADM_CYCLE' ? step('ADM_CYCLE', 'NOT_APPLICABLE', { notApplicable: { reason: 'Small fix', by: 'u', at: 'x' } }) : r) })),
    })
    render(<ChangeFootprint requestId="r1" />)
    await screen.findByText('es.fp.progress')
    fireEvent.click(within(stepRow('OBJECTS')).getByRole('button', { name: 'es.fp.remove' }))
    await waitFor(() => expect(fetch).toHaveBeenCalledWith('http://api/ea-services/requests/r1/links/l1', expect.objectContaining({ method: 'DELETE' })))
    await waitFor(() => expect(fetch.mock.calls.filter(c => String(c[0]).endsWith('/footprint')).length).toBe(2))
    await waitFor(() => expect(within(stepRow('ADM_CYCLE')).getByRole('button', { name: 'es.fp.mark_na' })).toBeEnabled())
    fireEvent.click(within(stepRow('ADM_CYCLE')).getByRole('button', { name: 'es.fp.mark_na' }))
    const save = within(stepRow('ADM_CYCLE')).getByRole('button', { name: 'es.fp.mark_na_save' })
    expect(save).toBeDisabled()
    fireEvent.change(within(stepRow('ADM_CYCLE')).getByLabelText('es.fp.na_why'), { target: { value: 'Small fix' } })
    await act(async () => { fireEvent.click(save) })
    await waitFor(() => expect(within(stepRow('ADM_CYCLE')).getByText('es.fp.status.NOT_APPLICABLE')).toBeInTheDocument())
    expect(fetch).toHaveBeenCalledWith('http://api/ea-services/requests/r1/footprint/ADM_CYCLE', expect.objectContaining({ method: 'PUT', body: JSON.stringify({ notApplicable: true, reason: 'Small fix' }) }))
  })

  it('is read only for the requester and hides kinds the reader may not view', async () => {
    api({ 'GET /ea-services/requests/r1/footprint': () => ok(fp({ canEdit: false, results: [step('SAVINGS', 'DONE', { items: [{ id: 'o1', name: '', hidden: true, linkId: 'l2' }] })] })) })
    render(<ChangeFootprint requestId="r1" />)
    expect(await screen.findByText('es.fp.hidden')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /es\.fp\.link|es\.fp\.mark_na|es\.fp\.remove/ })).toBeNull()
    expect(screen.queryByRole('link', { name: 'es.fp.hidden' })).toBeNull()
  })

  it('opens each kind of record where it lives', () => {
    expect(itemHref('BASELINE_VIEW', { id: 'v', name: 'x' })).toBe('/ea-views?viewId=v')
    expect(itemHref('ASSESSMENT', { id: 'd', name: 'x' })).toBe('/design-reviews?review=d')
    expect(itemHref('ADM_CYCLE', { id: 'c', name: 'x' })).toBe('/adm-cycles?cycle=c')
    expect(itemHref('HEALTH', { id: 'h', name: 'DATA' })).toBe('/architecture-health?domain=DATA')
    expect(itemHref('OBJECTS', { id: 'a', name: 'x', hidden: true })).toBeNull()
  })
})
