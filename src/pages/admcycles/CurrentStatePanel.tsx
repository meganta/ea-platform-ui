import { useEffect, useMemo, useState } from 'react'
import HelpTip from '../../components/HelpTip'
import { Cycle, CurrentState, DomainState, ReferenceCheck, StateRow, admApi } from './admCyclesApi'
import { ErrorBox, Ltr, day, fill } from './shared'

type T = (k: string) => string
const v = (n: number | null) => (n === null ? '—' : String(n))

/** The last stored check of one domain (kept on the cycle, shown before a new check is run). */
function LastCheck({ check, t }: { check: ReferenceCheck; t: T }) {
  return (
    <p className="ac-muted ac-small">
      {fill(t('ac.cs.last'), { date: day(check.checkedAt), implemented: check.counts.implemented, elements: check.counts.elements, applied: check.applied })}
      {check.health && check.health.level !== null && <> · {fill(t('ac.cs.health_line'), { level: check.health.level, completeness: check.health.completeness === null ? '—' : Math.round(check.health.completeness) })}</>}
    </p>
  )
}

/**
 * "Check against ArchMind": reads the domain's active reference architectures (what the Repository implements)
 * and its Architecture Health, and proposes bounded maturity changes the architect confirms. Applying writes the
 * cycle only (backend `current-state`).
 */
export function CurrentStatePanel({ cycle, domain, state, loading, error, onCheck, canApply, onApplied, t }: {
  cycle: Cycle; domain: string; state: CurrentState | null; loading: boolean; error: unknown; onCheck: () => void
  canApply: boolean; onApplied: (applied: number) => void; t: T
}) {
  const d: DomainState | undefined = state?.domains.find(x => x.domain === domain)
  const last = (cycle.content.domains as any)[domain]?.referenceCheck as ReferenceCheck | null | undefined
  const [chosen, setChosen] = useState<Set<string>>(new Set())
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  const [done, setDone] = useState<number | null>(null)
  useEffect(() => { setChosen(new Set((d?.rows || []).filter(r => r.change && r.preselect !== false).map(r => r.id))); setDone(null) }, [d])
  const rows = useMemo(() => (d?.rows || []).filter(r => all || r.change || r.outcome === 'UNVERIFIED' || r.outcome === 'UNRATED_IMPLEMENTED'), [d, all])
  const toggle = (id: string) => setChosen(s => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n })
  const apply = async () => {
    if (!window.confirm(fill(t('ac.cs.apply_confirm'), { n: chosen.size }))) return
    setBusy(true); setErr(null)
    try { const r = await admApi.applyCurrentState(cycle.id, [...chosen]); setDone(r.applied); onApplied(r.applied) } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  return (
    <section className="ac-card ac-cs" aria-labelledby={`cs-${domain}`}>
      <div className="ac-cs-head">
        <h3 id={`cs-${domain}`} className="ac-card-title">{t('ac.cs.title')} <HelpTip text={t('ac.cs.help')} /></h3>
        <button type="button" className="ac-btn" disabled={loading} onClick={onCheck}>{loading ? t('ac.cs.checking') : state ? t('ac.cs.recheck') : t('ac.cs.check')}</button>
      </div>
      <p className="ac-muted ac-small">{t('ac.cs.read_only')}</p>
      <ErrorBox error={error} t={t} />
      {!d && last && <LastCheck check={last} t={t} />}
      {d && (
        <>
          {!d.architectures.length ? <p className="ac-note">{t('ac.cs.no_reference')}</p> : (
            <p className="ac-small">{t('ac.cs.architectures')}: {d.architectures.map(a => `${a.name}${a.version ? ` (v${a.version})` : ''}`).join('، ')}</p>
          )}
          {d.notes.map((n, i) => <p key={i} className="ac-warn-text ac-small">{n}</p>)}
          <div className="stat-grid-5 ac-stats">
            <div className="ac-tile"><div className="ac-tile-n">{d.counts.implemented}</div><div>{t('ac.cs.implemented')}</div></div>
            <div className="ac-tile"><div className="ac-tile-n">{d.counts.notImplemented}</div><div>{t('ac.cs.not_implemented')}</div></div>
            <div className="ac-tile"><div className="ac-tile-n">{d.counts.unverified}</div><div>{t('ac.cs.unverified')}</div></div>
            <div className="ac-tile"><div className="ac-tile-n">{d.contradictions}</div><div>{t('ac.cs.contradictions')}</div></div>
            <div className="ac-tile"><div className="ac-tile-n">{d.health?.level ?? '—'}<span className="ac-small"> / 5</span></div><div>{t('ac.cs.health')}</div>
              {d.health?.completeness != null && <div className="ac-small">{fill(t('ac.cs.completeness'), { n: Math.round(d.health.completeness) })}</div>}</div>
          </div>
          {d.rows.length > 0 && (
            <>
              <div className="ac-actions">
                <label className="ac-check"><input type="checkbox" checked={all} onChange={e => setAll(e.target.checked)} /> {t('ac.cs.show_all')}</label>
                <span className="ac-muted ac-small">{fill(t('ac.cs.changes'), { n: d.changes })}</span>
              </div>
              <div className="ac-table-wrap"><table className="ac-table">
                <thead><tr>
                  {canApply && <th scope="col"><span className="ac-sr">{t('ac.cs.col.apply')}</span></th>}
                  <th scope="col">{t('ac.cs.col.component')}</th><th scope="col">{t('ac.cs.col.status')}</th><th scope="col">{t('ac.cs.col.implemented_by')}</th>
                  <th scope="col">{t('ac.cs.col.maturity')}</th><th scope="col">{t('ac.cs.col.outcome')}</th>
                </tr></thead>
                <tbody>{rows.map((r: StateRow) => (
                  <tr key={r.id} className={r.change ? 'ac-cs-change' : ''}>
                    {canApply && <td>{r.change && <input type="checkbox" aria-label={`${t('ac.cs.col.apply')} ${r.component}`} checked={chosen.has(r.id)} onChange={() => toggle(r.id)} />}</td>}
                    <td><span dir="auto">{r.component}</span>{r.element && <div className="ac-muted ac-small"><Ltr>{r.element.name}</Ltr></div>}</td>
                    <td>{r.status ? <span className={`ac-badge ac-ref-${r.status}`}>{t(`ac.cs.status.${r.status}`)}</span> : <span className="ac-muted">—</span>}</td>
                    <td className="ac-small" dir="auto">{r.implementedBy.length ? r.implementedBy.slice(0, 4).join('، ') + (r.implementedBy.length > 4 ? ` +${r.implementedBy.length - 4}` : '') : <span className="ac-muted">{r.status ? t('ac.cs.none_recorded') : ''}</span>}</td>
                    <td><Ltr>{r.change ? `${v(r.recorded)} → ${v(r.proposed)}` : v(r.recorded)}</Ltr></td>
                    <td className="ac-small">{t(`ac.cs.outcome.${r.outcome}`)}</td>
                  </tr>
                ))}</tbody>
              </table></div>
              {!rows.length && <p className="ac-muted">{t('ac.cs.nothing')}</p>}
              <ErrorBox error={err} t={t} />
              {canApply && d.changes > 0 && (
                <div className="ac-actions">
                  <button type="button" className="ac-btn ac-btn-primary" disabled={busy || !chosen.size} onClick={apply}>{busy ? t('ac.saving') : fill(t('ac.cs.apply'), { n: chosen.size })}</button>
                  {done !== null && <span role="status" className="ac-ok">{fill(t('ac.cs.applied'), { n: done })}</span>}
                </div>
              )}
              {!canApply && d.changes > 0 && <p className="ac-muted ac-small">{t('ac.cs.no_rights')}</p>}
            </>
          )}
        </>
      )}
    </section>
  )
}
