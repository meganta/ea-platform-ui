import { useEffect, useState } from 'react'
import { COMPLEXITY, CRITERIA, INIT_DECISIONS, Initiative, MANDATORY, PRIORITIES, admApi } from './admCyclesApi'
import { ErrorBox, LinesEditor, Ltr, ReadField, SectionCard, TextField } from './shared'
import type { TabProps } from './Workspace'

const blank = (n: number): Initiative => ({
  code: `I${String(n).padStart(2, '0')}`, name: '', sponsor: '', description: '', scope: '', priority: 'MEDIUM', start: '', end: '', alignment: '', existing: '', outcomes: '',
  steps: [], stakeholders: [], dependencies: '', achieved: '', costCapex: '', costOpex: '', complexity: '', decision: '', decisionNote: '', mandatory: {}, scores: {},
})
const HALF = /^\d{4}-H[12]$/

/** Initiatives with the roadmap's prioritisation: mandatory check, six weighted criteria, rank (computed by the platform). */
export default function InitiativesTab({ cycle, canEdit, save, t, focus }: TabProps) {
  const [list, setList] = useState<Initiative[]>(cycle.content.initiatives.map(i => ({ ...blank(0), ...i, mandatory: i.mandatory || {}, scores: i.scores || {} })))
  const [open, setOpen] = useState<number | null>(focus?.initiative ?? (list.length ? 0 : null))
  const show = (i: number) => { setOpen(i); setTimeout(() => document.getElementById(`in-card-${i}`)?.scrollIntoView?.({ behavior: 'smooth', block: 'start' }), 0) }
  useEffect(() => { if (focus?.initiative !== undefined) show(focus.initiative) }, [focus]) // eslint-disable-line react-hooks/exhaustive-deps
  const [note, setNote] = useState(cycle.content.prioritisation)
  const [err, setErr] = useState<unknown>(null)
  const set = (i: number, patch: Partial<Initiative>) => setList(l => l.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const prefill = async () => {
    setErr(null)
    try {
      const r = await admApi.prefill(cycle.id, 'initiatives')
      const have = new Set(list.map(x => x.name))
      setList(l => [...l, ...(r.initiatives || []).filter(x => !have.has(x.name)).map((x, k) => ({ ...blank(l.length + k + 1), ...x, mandatory: {}, scores: {} }))])
    } catch (e) { setErr(e) }
  }
  const saved = (i: number) => (cycle.content.initiatives[i]?.name === list[i]?.name ? cycle.priority[i] : undefined)
  const bad = list.filter(x => (x.start && !HALF.test(x.start)) || (x.end && !HALF.test(x.end)))
  return (
    <>
      {list.length > 0 && (
        <section className="ac-card" aria-labelledby="in-ranked">
          <h3 id="in-ranked" className="ac-card-title">{t('ac.init.ranked')}</h3>
          <div className="ac-table-wrap"><table className="ac-table ac-table-click">
            <thead><tr>{['rank', 'code', 'name', 'priority', 'score', 'decision', 'period'].map(h => <th key={h} scope="col">{t(`ac.init.col.${h}`)}</th>)}</tr></thead>
            <tbody>
              {list.map((x, i) => ({ x, i, p: saved(i) }))
                .sort((a, b) => (a.x.decision === 'REJECTED' ? 1 : 0) - (b.x.decision === 'REJECTED' ? 1 : 0) || (a.p?.rank ?? 999) - (b.p?.rank ?? 999))
                .map(({ x, i, p }) => (
                  <tr key={i} className={x.decision === 'REJECTED' ? 'ac-row-rejected' : ''} onClick={() => show(i)}>
                    <td>{x.decision === 'REJECTED' || !p?.rank ? '–' : `#${p.rank}`}</td>
                    <td><Ltr className="ac-code">{x.code}</Ltr></td>
                    <td><button type="button" className="ac-btn ac-btn-link ac-td-link" onClick={e => { e.stopPropagation(); show(i) }}>{x.name || t('ac.unnamed')}</button></td>
                    <td>{x.decision === 'REJECTED' ? '—' : p?.band ? <span className={`ac-badge ac-band-badge-${p.band}`}>{t(`ac.priority.${p.band}`)}</span> : t('ac.not_scored')}</td>
                    <td className="ac-td-score">{p?.total != null ? <><span className="ac-sbar"><span className={`ac-sbar-fill ac-band-${x.decision === 'REJECTED' ? 'REJECTED' : p.band || 'NONE'}`} style={{ width: `${p.total}%` }} /></span> <Ltr>{`${p.total}`}</Ltr></> : '—'}</td>
                    <td>{x.decision ? <span className={`ac-badge ${x.decision === 'REJECTED' ? 'ac-badge-rejected' : 'ac-badge-original'}`}>{t(`ac.decision.${x.decision}`)}</span> : <span className="ac-muted">{t('ac.decision.none')}</span>}</td>
                    <td><Ltr>{[x.start, x.end].filter(Boolean).join(' – ') || '—'}</Ltr></td>
                  </tr>
                ))}
            </tbody>
          </table></div>
        </section>
      )}
      <details className="ac-card ac-method">
        <summary className="ac-card-title">{t('ac.sec.method')}</summary>
        <ol className="ac-list">
          <li>{t('ac.method.1')}<ul className="ac-list">{MANDATORY.map(m => <li key={m}>{t(`ac.mand.${m}`)}</li>)}</ul></li>
          <li>{t('ac.method.2')}<ul className="ac-list">{CRITERIA.map(c => <li key={c.key}>{t(`ac.crit.${c.key}`)} — {c.weight}</li>)}</ul></li>
          <li>{t('ac.method.3')}</li>
        </ol>
      </details>
      <SectionCard title={t('ac.sec.initiatives')} help={t('ac.sec_help.initiatives')} canEdit={canEdit} t={t}
        onSave={async () => { if (bad.length) throw new Error(t('ac.bad_half')); await save('initiatives', list); await save('prioritisation', note) }}>
        {canEdit && <div className="ac-actions"><button type="button" className="ac-btn" onClick={() => { setList(l => [...l, blank(l.length + 1)]); setOpen(list.length) }}>+ {t('ac.add_initiative')}</button><button type="button" className="ac-btn" onClick={prefill}>{t('ac.prefill_initiatives')}</button></div>}
        <ErrorBox error={err} t={t} />
        {!list.length && <p className="ac-muted">{t('ac.no_rows')}</p>}
        {list.map((x, i) => {
          const p = saved(i)
          const id = `in-${i}`
          return (
            <div key={i} id={`in-card-${i}`} className="ac-init">
              <button type="button" className="ac-init-head" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                <span className="ac-code">{x.code}</span> <strong>{x.name || t('ac.unnamed')}</strong>
                {x.decision === 'REJECTED' && <span className="ac-badge ac-badge-rejected">{t('ac.decision.REJECTED')}</span>}
                <span className="ac-init-score">{x.decision === 'REJECTED' ? t('ac.rejected_not_ranked') : p?.band ? `${t(`ac.priority.${p.band}`)} · ${p.total === null ? '—' : `${p.total}/100`} · #${p.rank}` : p ? t('ac.not_scored') : t('ac.unsaved')}</span>
              </button>
              {open === i && (
                <div className="ac-init-body">
                  <div className="ac-row-fields">
                    {(['code', 'name', 'sponsor', 'scope', 'start', 'end', 'costCapex', 'costOpex', 'existing', 'alignment'] as const).map(k => !canEdit ? <ReadField key={k} label={t(`ac.f.${k}`)} value={x[k]} /> : (
                      <div key={k} className="ac-field">
                        <label htmlFor={`${id}-${k}`} className="ac-label">{t(`ac.f.${k}`)}</label>
                        <input id={`${id}-${k}`} className="ac-input" value={x[k]} disabled={!canEdit} placeholder={k === 'start' || k === 'end' ? '2026-H1' : undefined} onChange={e => set(i, { [k]: e.target.value })} />
                      </div>
                    ))}
                    {!canEdit ? (
                      <>
                        <ReadField label={t('ac.f.complexity')} value={t(`ac.complexity.${x.complexity || 'none'}`)} />
                        <ReadField label={t('ac.f.priority')} value={t(`ac.priority.${x.priority}`)} />
                        <ReadField label={t('ac.f.decision')} value={t(`ac.decision.${x.decision || 'none'}`)} />
                      </>
                    ) : (
                      <>
                    <div className="ac-field">
                      <label htmlFor={`${id}-cx`} className="ac-label">{t('ac.f.complexity')}</label>
                      <select id={`${id}-cx`} className="ac-input" value={x.complexity} disabled={!canEdit} onChange={e => set(i, { complexity: e.target.value })}>
                        {COMPLEXITY.map(c => <option key={c} value={c}>{t(`ac.complexity.${c || 'none'}`)}</option>)}
                      </select>
                    </div>
                    <div className="ac-field">
                      <label htmlFor={`${id}-pr`} className="ac-label">{t('ac.f.priority')}</label>
                      <select id={`${id}-pr`} className="ac-input" value={x.priority} disabled={!canEdit} onChange={e => set(i, { priority: e.target.value })}>
                        {PRIORITIES.map(c => <option key={c} value={c}>{t(`ac.priority.${c}`)}</option>)}
                      </select>
                      <div className="ac-hint">{t('ac.hint.priority')}</div>
                    </div>
                    <div className="ac-field">
                      <label htmlFor={`${id}-dec`} className="ac-label">{t('ac.f.decision')}</label>
                      <select id={`${id}-dec`} className="ac-input" value={x.decision || ''} disabled={!canEdit} onChange={e => set(i, { decision: e.target.value })}>
                        {INIT_DECISIONS.map(c => <option key={c} value={c}>{t(`ac.decision.${c || 'none'}`)}</option>)}
                      </select>
                      <div className="ac-hint">{t('ac.hint.decision')}</div>
                    </div>
                      </>
                    )}
                  </div>
                  {x.decision === 'REJECTED' && <TextField id={`${id}-decn`} label={t('ac.f.decisionNote')} value={x.decisionNote || ''} onChange={v => set(i, { decisionNote: v })} disabled={!canEdit} rows={2} />}
                  <TextField id={`${id}-desc`} label={t('ac.f.description')} value={x.description} onChange={v => set(i, { description: v })} disabled={!canEdit} rows={3} />
                  <TextField id={`${id}-out`} label={t('ac.f.outcomes')} value={x.outcomes} onChange={v => set(i, { outcomes: v })} disabled={!canEdit} rows={2} />
                  <LinesEditor id={`${id}-steps`} label={t('ac.f.steps')} value={x.steps} onChange={v => set(i, { steps: v })} disabled={!canEdit} />
                  <LinesEditor id={`${id}-sh`} label={t('ac.f.stakeholders')} value={x.stakeholders} onChange={v => set(i, { stakeholders: v })} disabled={!canEdit} />
                  <TextField id={`${id}-dep`} label={t('ac.f.dependencies')} value={x.dependencies} onChange={v => set(i, { dependencies: v })} disabled={!canEdit} rows={2} />
                  <TextField id={`${id}-ach`} label={t('ac.f.achieved')} hint={t('ac.hint.lines')} value={x.achieved} onChange={v => set(i, { achieved: v })} disabled={!canEdit} rows={2} />
                  {!canEdit ? (
                    <>
                      <ReadField wide label={t('ac.mandatory_check')} value={MANDATORY.filter(m => x.mandatory?.[m]).map(m => t(`ac.mand.${m}`)).join(' · ') || t('ac.mand_none')} />
                      <div className="ac-table-wrap"><table className="ac-table">
                        <thead><tr><th scope="col">{t('ac.criterion')}</th><th scope="col">{t('ac.weight')}</th><th scope="col">{t('ac.score')}</th><th scope="col">{t('ac.f.reason')}</th></tr></thead>
                        <tbody>{CRITERIA.map(c => { const sc = x.scores?.[c.key]; return <tr key={c.key}><td>{t(`ac.crit.${c.key}`)}</td><td>{c.weight}</td><td>{sc?.score ? `${sc.score} - ${t(`ac.scale.${sc.score}`)}` : '—'}</td><td dir="auto">{sc?.reason || ''}</td></tr> })}</tbody>
                      </table></div>
                    </>
                  ) : (
                    <>
                  <fieldset className="ac-fieldset">
                    <legend className="ac-label">{t('ac.mandatory_check')}</legend>
                    <div className="ac-checks">
                      {MANDATORY.map(m => (
                        <label key={m} className="ac-check"><input type="checkbox" checked={!!x.mandatory?.[m]} disabled={!canEdit} onChange={e => set(i, { mandatory: { ...x.mandatory, [m]: e.target.checked } })} /> {t(`ac.mand.${m}`)}</label>
                      ))}
                    </div>
                  </fieldset>
                  <div className="ac-score-grid">
                    {CRITERIA.map(c => {
                      const s = x.scores?.[c.key] || { score: null, reason: '' }
                      const put = (patch: Partial<typeof s>) => set(i, { scores: { ...x.scores, [c.key]: { ...s, ...patch } } })
                      return (
                        <div key={c.key} className="ac-score">
                          <label htmlFor={`${id}-${c.key}`} className="ac-label">{t(`ac.crit.${c.key}`)} ({c.weight})</label>
                          <select id={`${id}-${c.key}`} className="ac-input" value={s.score ?? ''} disabled={!canEdit} onChange={e => put({ score: e.target.value ? Number(e.target.value) : null })}>
                            <option value="">—</option>
                            {[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n} - {t(`ac.scale.${n}`)}</option>)}
                          </select>
                          <label htmlFor={`${id}-${c.key}-r`} className="ac-label ac-small">{t('ac.f.reason')}</label>
                          <input id={`${id}-${c.key}-r`} className="ac-input" value={s.reason} disabled={!canEdit} onChange={e => put({ reason: e.target.value })} />
                        </div>
                      )
                    })}
                  </div>
                    </>
                  )}
                  {canEdit && <button type="button" className="ac-btn ac-btn-link" onClick={() => { setList(l => l.filter((_, k) => k !== i)); setOpen(null) }}>{t('ac.remove_initiative')}</button>}
                </div>
              )}
            </div>
          )
        })}
        <TextField id="in-note" label={t('ac.f.prioritisation')} value={note} onChange={setNote} disabled={!canEdit} rows={3} />
      </SectionCard>
    </>
  )
}
