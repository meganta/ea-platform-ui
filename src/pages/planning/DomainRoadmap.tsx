import { useEffect, useMemo, useState } from 'react'
import HelpTip from '../../components/HelpTip'
import { useLang } from '../../contexts/LangContext'
import { Chip } from './RoadmapChip'
import { ChangeItem, DomainLane, LineState, RoadmapApi, byType, day, domainLanes, fill, stateLabel, stateStatus, STATUS_TONE } from './roadmapModel'

/** Large groups (journey touchpoints, steps) are listed only on request. */
const LIST_LIMIT = 12

/**
 * The roadmap per domain: an overview of every domain across the line
 * (Current -> transitions -> Target) and, for one domain, what changes in it
 * at each state. Built only from the change register; nothing is recomputed.
 */
export function DomainRoadmapPanel({ data, api, onShowChanges }: { data: any; api: RoadmapApi; onShowChanges: (f: { domain: string; stateId?: string }) => void }) {
  const { t } = useLang()
  const [res, setRes] = useState<{ total: number; truncated: boolean; items: ChangeItem[] } | null>(null)
  const [err, setErr] = useState('')
  const [domain, setDomain] = useState('')
  useEffect(() => {
    setErr('')
    api.get('/architecture-roadmap/changes').then(setRes).catch((e: any) => setErr(e.message || 'error'))
  }, [api, data])

  const line: LineState[] = useMemo(() => data.line || [], [data])
  const states = useMemo(() => line.filter(s => s.label !== 'CURRENT'), [line])
  const lanes = useMemo(() => domainLanes(line, res?.items || []), [line, res])
  const lane = lanes.find(l => l.domain === domain) || null

  if (err) return <p className="rm-error" role="alert">{t('roadmap.error')} {err}</p>
  if (!res) return <p className="rm-muted" aria-busy="true">{t('roadmap.loading')}</p>
  if (!lanes.length) return <p className="rm-muted">{t('roadmap.d.empty')}</p>

  return (
    <div className="rm-dr">
      <p className="rm-sub" style={{ marginTop: 0 }}>{t('roadmap.dr.intro')}<HelpTip text={t('roadmap.dr.help')} /></p>
      {res.truncated && <p className="rm-error" role="status">{fill(t('roadmap.dr.truncated'), { shown: res.items.length, total: res.total })}</p>}

      <div className="rm-dr-picker" role="tablist" aria-label={t('roadmap.dr.pick')}>
        <button type="button" role="tab" aria-selected={!domain} className="rm-dr-pill" onClick={() => setDomain('')}>{t('roadmap.dr.all')}</button>
        {lanes.map(l => (
          <button key={l.domain} type="button" role="tab" aria-selected={domain === l.domain} className="rm-dr-pill" onClick={() => setDomain(l.domain)}>
            {l.domainName} <span className="rm-dr-count">{l.total}</span>
          </button>
        ))}
      </div>

      {lane
        ? <DomainDetail lane={lane} states={states} onShowChanges={stateId => onShowChanges({ domain: lane.domain, stateId })} />
        : <Overview lanes={lanes} states={states} onPick={setDomain} />}
    </div>
  )
}

function CellCounts({ c }: { c: { introduce: unknown[]; retire: unknown[]; modify: unknown[]; links: number } }) {
  const { t } = useLang()
  const parts: Array<[string, number, string]> = [['add', c.introduce.length, 'good'], ['retire', c.retire.length, 'warn'], ['modify', c.modify.length, 'info'], ['links', c.links, 'muted']]
  return <span className="rm-row">{parts.filter(p => p[1] > 0).map(([k, n, tone]) => <Chip key={k} tone={tone}>{fill(t(`roadmap.dr.n_${k}`), { n })}</Chip>)}</span>
}

function Overview({ lanes, states, onPick }: { lanes: DomainLane[]; states: LineState[]; onPick: (d: string) => void }) {
  const { t } = useLang()
  return (
    <div className="rm-table-wrap">
      <table className="rm-table rm-dr-matrix">
        <caption className="rm-sub" style={{ textAlign: 'start', captionSide: 'top' }}>{t('roadmap.dr.matrix')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('roadmap.d.domain')}</th>
            {states.map(s => <th key={s.id} scope="col"><div className="rm-state-kicker">{stateLabel(s, t)}</div><div className="rm-dr-colname" title={s.name}>{s.name}</div><div className="rm-muted" style={{ fontSize: 11 }}>{day(s.horizonDate) || t('roadmap.not_set')}</div></th>)}
            <th scope="col" className="num">{t('roadmap.d.total')}</th>
          </tr>
        </thead>
        <tbody>
          {lanes.map(l => (
            <tr key={l.domain}>
              <th scope="row"><button type="button" className="btn btn-secondary btn-sm" onClick={() => onPick(l.domain)}>{l.domainName}</button></th>
              {states.map(s => { const c = l.cells[s.id]; return <td key={s.id}>{c.total ? <CellCounts c={c} /> : <span className="rm-muted">—</span>}</td> })}
              <td className="num">{l.total}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function DomainDetail({ lane, states, onShowChanges }: { lane: DomainLane; states: LineState[]; onShowChanges: (stateId: string) => void }) {
  const { t } = useLang()
  const withChanges = states.filter(s => lane.cells[s.id]?.total)
  return (
    <div>
      <h3 className="rm-h3">{fill(t('roadmap.dr.domain_title'), { domain: lane.domainName })}</h3>
      <p className="rm-sub" style={{ marginTop: 0 }}>{fill(t('roadmap.dr.domain_sub'), { n: lane.total, states: withChanges.length })}</p>
      <ol className="rm-dr-timeline">
        {states.map(s => {
          const c = lane.cells[s.id]
          const status = stateStatus(s)
          return (
            <li key={s.id} className={`rm-dr-step ${s.label}${c.total ? '' : ' empty'}`}>
              <div className="rm-dr-when">
                <div className="rm-state-kicker">{stateLabel(s, t)}</div>
                <div className="rm-dr-date">{day(s.horizonDate) || t('roadmap.not_set')}</div>
              </div>
              <div className="rm-dr-body">
                <div className="rm-item-head">
                  <span className="rm-item-name">{s.name}</span>
                  <span className="rm-row"><Chip tone={STATUS_TONE[status]}>{t(`roadmap.status.${status}`)}</Chip><CellCounts c={c} /></span>
                </div>
                {c.total === 0 ? <p className="rm-muted" style={{ fontSize: 12 }}>{t('roadmap.dr.no_change')}</p> : (
                  <>
                    <Group kind="add" items={c.introduce} />
                    <Group kind="retire" items={c.retire} />
                    <Group kind="modify" items={c.modify} />
                    {c.links > 0 && <p className="rm-muted" style={{ fontSize: 12 }}>{fill(t('roadmap.dr.links_line'), { n: c.links })}</p>}
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => onShowChanges(s.id)}>{t('roadmap.dr.open_changes')}</button>
                  </>
                )}
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}

function Group({ kind, items }: { kind: 'add' | 'retire' | 'modify'; items: ChangeItem[] }) {
  const { t } = useLang()
  const [open, setOpen] = useState<Record<string, boolean>>({})
  if (!items.length) return null
  return (
    <div className="rm-dr-group">
      <div className="rm-dr-group-title">{t(`roadmap.dr.group_${kind}`)}</div>
      {byType(items).map(g => {
        const shown = open[g.type] || g.items.length <= LIST_LIMIT
        return (
          <div key={g.type} className="rm-dr-type">
            <span className="rm-dr-type-name">{g.type} ({g.items.length})</span>
            {shown ? (
              <ul className={`rm-dr-objects ${kind}`}>
                {g.items.map(i => (
                  <li key={i.id}>
                    <a href={`/repository?asset=${i.objectId}`}>{i.objectName}</a>
                    {i.workPackageName ? <span className="rm-muted" style={{ fontSize: 11 }}> · {i.workPackageName}</span> : <span className="rm-muted" style={{ fontSize: 11 }}> · {t('roadmap.dr.unplanned')}</span>}
                  </li>
                ))}
              </ul>
            ) : (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(o => ({ ...o, [g.type]: true }))}>{fill(t('roadmap.dr.show_all'), { n: g.items.length })}</button>
            )}
          </div>
        )
      })}
    </div>
  )
}
