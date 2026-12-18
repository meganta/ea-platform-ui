import { useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { PathStep, Procedure, ProcedurePreview, ProcessRef, ServiceWorkflow, easvcApi, nm } from './easvcApi'
import { ErrorBox, categoryClass, fill } from './shared'

const roleOf = (x: { roleAr?: string | null; roleEn?: string | null }, isAR: boolean) => (isAR ? x.roleAr || x.roleEn : x.roleEn || x.roleAr) || ''

/** Items grouped by the procedure they belong to, in order of first appearance (items of no procedure first). */
export function groupByProcess<T extends { process?: ProcessRef }>(items: T[]): Array<{ process: ProcessRef | null; items: T[] }> {
  const groups: Array<{ process: ProcessRef | null; items: T[] }> = []
  for (const it of items) {
    const code = it.process?.code ?? null
    let g = groups.find(x => (x.process?.code ?? null) === code)
    if (!g) { g = { process: it.process ?? null, items: [] }; code === null ? groups.unshift(g) : groups.push(g) }
    g.items.push(it)
  }
  return groups
}

/** A service flow run by documented procedures: each procedure's steps with who does them, days and the outcomes of its decisions. */
export function ProcessFlow({ workflow }: { workflow: ServiceWorkflow }) {
  const { t, isAR } = useLang()
  const steps = workflow.statuses.filter(s => s.category !== 'DONE' && s.category !== 'CLOSED')
  return (
    <div className="es-proc-flow">
      {groupByProcess(steps).map(g => (
        <section key={g.process?.code ?? 'none'} className="es-proc-group">
          {g.process && <h5>{nm(g.process, isAR)} <span className="es-dim" dir="ltr">{/^OS-/.test(g.process.code) ? g.process.code : ''}</span></h5>}
          <ol className="es-flow">
            {g.items.map(s => {
              const outs = workflow.transitions.filter(tr => tr.from.includes(s.code))
              return (
                <li key={s.code}>
                  <strong>{nm(s, isAR)}</strong>
                  <span className="es-dim">{[roleOf(s, isAR), typeof s.days === 'number' ? fill(t('es.proc.days'), { n: s.days }) : '', (s.systems || []).join('، ')].filter(Boolean).map(x => ` · ${x}`).join('')}</span>
                  {outs.length > 1 && <div className="es-dim">{t('es.proc.outcomes')}: {outs.map(o => nm(o, isAR)).join(' / ')}</div>}
                </li>
              )
            })}
          </ol>
        </section>
      ))}
    </div>
  )
}

/** A request's progress grouped by the procedures its service runs, with each step's role and days. */
export function ProcessPath({ path }: { path: PathStep[] }) {
  const { t, isAR } = useLang()
  return (
    <div className="es-proc-flow">
      {groupByProcess(path).map(g => (
        <section key={g.process?.code ?? 'none'} className="es-proc-group">
          {g.process && <h4>{nm(g.process, isAR)}</h4>}
          {g.process && g.items.every(p => p.state === 'SKIPPED') ? <p className="es-dim es-small">{t('es.path.skipped_group')}</p> : (
          <ol className="es-path">
            {g.items.map(p => (
              <li key={p.code} className={`es-path-${p.state.toLowerCase()}`} aria-current={p.state === 'CURRENT' ? 'step' : undefined}>
                {isAR ? p.nameAr : p.nameEn}
                {(p.roleAr || typeof p.days === 'number') && (
                  <span className="es-dim es-small">{[roleOf(p, isAR), typeof p.days === 'number' ? fill(t('es.proc.days'), { n: p.days }) : ''].filter(Boolean).join(' · ')}</span>
                )}
              </li>
            ))}
          </ol>
          )}
        </section>
      ))}
    </div>
  )
}

/** The EA department's documented procedures: what each one does step by step, who runs it and which services use it. */
export function ProceduresView() {
  const { t, isAR } = useLang()
  const [list, setList] = useState<Procedure[] | null>(null)
  const [err, setErr] = useState<unknown>(null)
  const [open, setOpen] = useState<string | null>(null)
  useEffect(() => { easvcApi.procedures().then(setList).catch(setErr) }, [])
  if (err) return <ErrorBox error={err} t={t} />
  if (!list) return <p className="es-dim">{t('es.loading')}</p>
  const stepName = (p: Procedure, key: string) => (key === 'END' ? (isAR ? p.endAr : p.endEn) : nm(p.steps.find(s => s.key === key), isAR))
  return (
    <div className="es-procedures">
      <p className="es-dim">{t('es.proc.intro')} <HelpTip text={t('es.proc.help')} /></p>
      {list.map(p => {
        const expanded = open === p.code
        return (
          <article key={p.code} className="es-card" data-testid={`procedure-${p.code}`}>
            <div className="es-service-head">
              <span className="es-code" dir="ltr">{p.documentedCode || t('es.proc.no_code')}</span>
              <h3>{nm(p, isAR)}</h3>
            </div>
            <div className="es-tags">
              <span className="es-badge es-neutral">{t(`es.proc.trigger.${p.trigger}`)}</span>
              <span className="es-badge es-neutral">{fill(t('es.proc.steps_count'), { n: p.steps.filter(s => s.kind !== 'CALL').length })}</span>
              {p.usualDays && <span className="es-badge es-neutral">{fill(t('es.proc.usual_days'), { n: p.usualDays })}</span>}
              {p.services.map(c => <span key={c} className="es-badge es-info">{fill(t('es.proc.runs'), { code: c })}</span>)}
              {p.calledBy.length > 0 && <span className="es-badge es-neutral">{fill(t('es.proc.called_by'), { codes: p.calledBy.join('، ') })}</span>}
            </div>
            <div className="es-row">
              {p.repositoryAsset
                ? <a className="btn btn-secondary" href={`/repository?asset=${encodeURIComponent(p.repositoryAsset.id)}`}>{t('es.proc.open_repo')}{p.repositoryAsset.assetCode ? ` (${p.repositoryAsset.assetCode})` : ''}</a>
                : <span className="es-dim">{t('es.proc.not_in_repo')}</span>}
              <button className="btn btn-secondary" aria-expanded={expanded} onClick={() => setOpen(expanded ? null : p.code)}>{expanded ? t('es.hide_details') : t('es.proc.show_steps')}</button>
            </div>
            {expanded && (
              <div className="es-table-wrap">
                <table className="es-table">
                  <thead><tr><th>#</th><th>{t('es.proc.step')}</th><th>{t('es.proc.role')}</th><th>{t('es.proc.days_col')}</th><th>{t('es.proc.systems')}</th><th>{t('es.proc.then')}</th></tr></thead>
                  <tbody>
                    {p.steps.map((s, i) => (
                      <tr key={s.key}>
                        <td>{i + 1}</td>
                        <td>{s.kind === 'CALL' ? <em>{fill(t('es.proc.calls'), { name: nm(s, isAR) })}</em> : nm(s, isAR)}</td>
                        <td>{roleOf(s, isAR)}</td>
                        <td>{s.days ?? '—'}</td>
                        <td dir="ltr">{s.systems.join(', ')}</td>
                        <td>{s.options.length
                          ? <ul className="es-list">{s.options.map((o, k) => <li key={k}>{isAR ? o.labelAr : o.labelEn} → {stepName(p, o.next)}</li>)}</ul>
                          : stepName(p, s.next || 'END')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p className="es-dim">{t('es.proc.ends')}: {isAR ? p.endAr : p.endEn}</p>
              </div>
            )}
          </article>
        )
      })}
    </div>
  )
}

/** Settings: run services by their documented procedures (or go back to the service guide flow), after seeing what changes. */
export function ProcedureWorkflowsCard({ onChanged }: { onChanged: () => void }) {
  const { t, isAR } = useLang()
  const [rows, setRows] = useState<ProcedurePreview[] | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [err, setErr] = useState<unknown>(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const load = () => easvcApi.previewProcedures().then(r => { setRows(r); setPicked(r.filter(x => x.current.source !== 'PROCESS').map(x => x.code)) }).catch(setErr)
  useEffect(() => { load() }, [])
  async function apply(source: 'PROCESS' | 'GUIDE') {
    if (!picked.length) return
    if (!window.confirm(t(source === 'PROCESS' ? 'es.proc.confirm_apply' : 'es.proc.confirm_guide'))) return
    setBusy(true); setErr(null); setDone(null)
    try {
      const r = await easvcApi.applyProcedures(picked, source)
      setDone(fill(t(source === 'PROCESS' ? 'es.proc.applied' : 'es.proc.back_to_guide'), { codes: r.applied.map(a => a.code).join('، ') }))
      await load(); onChanged()
    } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  const toggle = (code: string) => setPicked(p => (p.includes(code) ? p.filter(c => c !== code) : [...p, code]))
  return (
    <section className="es-card">
      <h3>{t('es.proc.set_title')} <HelpTip text={t('es.proc.set_help')} /></h3>
      <ErrorBox error={err} t={t} />
      {done && <p role="status" className="es-ok">{done}</p>}
      {rows && (
        <div className="es-table-wrap">
          <table className="es-table">
            <thead><tr><th><span className="sr-only">{t('es.proc.pick')}</span></th><th>{t('es.proc.service')}</th><th>{t('es.proc.procedures')}</th><th>{t('es.proc.now')}</th><th>{t('es.proc.after')}</th><th>{t('es.proc.running')}</th></tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.code}>
                  <td><input type="checkbox" id={`proc-pick-${r.code}`} checked={picked.includes(r.code)} onChange={() => toggle(r.code)} /></td>
                  <td><label htmlFor={`proc-pick-${r.code}`}>{r.code} · {nm(r, isAR)}</label></td>
                  <td>{r.proposed.processes.map(p => nm(p, isAR)).join(' + ')}</td>
                  <td>{t(`es.source.${r.current.source}`)} · {fill(t('es.proc.shape'), { s: r.current.steps, d: r.current.slaDays ?? '—' })}</td>
                  <td>{fill(t('es.proc.shape'), { s: r.proposed.steps, d: r.proposed.slaDays ?? '—' })}{r.jiraMappingsUnmatched > 0 && <div className="es-warn-text">{fill(t('es.proc.jira_unmatched'), { n: r.jiraMappingsUnmatched })}</div>}</td>
                  <td>{r.runningRequests}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="es-dim">{t('es.proc.running_note')}</p>
      <div className="es-row">
        <button className="btn btn-primary" disabled={busy || !picked.length} onClick={() => apply('PROCESS')}>{fill(t('es.proc.apply'), { n: picked.length })}</button>
        <button className="btn btn-secondary" disabled={busy || !picked.length} onClick={() => apply('GUIDE')}>{t('es.proc.guide')}</button>
      </div>
    </section>
  )
}

export { categoryClass }
