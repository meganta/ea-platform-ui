import { ProcessPath } from './Procedures'
import ChangeFootprint from './ChangeFootprint'
import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { Action, RequestDetail as Detail, easvcApi, label, nm, personName } from './easvcApi'
import { InputFields, filesList } from './RequestForm'
import { ErrorBox, MAX_FILE, categoryClass, day, fill } from './shared'

/** A person named on a recorded step, with their role in the reader's language. */
const stepPerson = (p: { name: string; roleAr?: string; roleEn?: string }, isAR: boolean) => {
  const role = isAR ? p.roleAr || p.roleEn : p.roleEn || p.roleAr
  return role ? `${p.name} (${role})` : p.name
}

/** One request: where it is, the next steps the reader can take, information, files, comments, history, Jira and rating. */
export default function RequestDetail({ id, canAssign, onBack }: { id: string; canAssign: boolean; onBack: () => void }) {
  const { t, isAR } = useLang()
  const [r, setR] = useState<Detail | null>(null)
  const [error, setError] = useState<unknown>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [comment, setComment] = useState('')
  const [values, setValues] = useState<Record<string, string>>({})
  const [files, setFiles] = useState<Record<string, File | null>>({})
  const [note, setNote] = useState('')
  const [rating, setRating] = useState(5)
  const [feedback, setFeedback] = useState('')
  const [people, setPeople] = useState<Array<{ id: string; name: string; nameAr: string | null }>>([])
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => { easvcApi.request(id).then(x => { setR(x); setError(null) }).catch(setError) }, [id])
  useEffect(() => { load() }, [load])
  useEffect(() => { if (canAssign) easvcApi.assignees().then(setPeople).catch(() => setPeople([])) }, [canAssign])

  async function run(fn: () => Promise<Detail>) {
    setBusy(true); setError(null)
    try { setR(await fn()); return true } catch (e) { setError(e); return false } finally { setBusy(false) }
  }
  function choose(a: Action | null) { setAction(a); setComment(''); setValues({}); setFiles({}) }
  async function take(e: React.FormEvent) {
    e.preventDefault()
    if (!action) return
    const big = filesList(files).find(f => f.file.size > MAX_FILE)
    if (big) { setError(new Error(fill(t('es.file_too_big'), { name: big.file.name }))); return }
    if (await run(() => easvcApi.step(id, action.code, comment, values, filesList(files)))) choose(null)
  }

  if (!r) return (
    <div>
      <button className="btn btn-secondary" onClick={onBack}>{t('es.back')}</button>
      {error ? <ErrorBox error={error} t={t} /> : <p>{t('es.loading')}</p>}
    </div>
  )

  const finished = r.statusCategory === 'DONE' || r.statusCategory === 'CLOSED'
  const inputLabel = (key: string) => { const i = r.inputs.find(x => x.key === key); if (i) return label(i, isAR); const k = `es.field.${key}`; return t(k) === k ? key : t(k) }
  // Platform keys (e.g. _import) are not information the requester gave.
  const shownValues = Object.entries(r.values || {}).filter(([k, v]) => !k.startsWith('_') && (typeof v !== 'object' || v === null))
  const imported = (r.values as any)?._import as { source?: string } | undefined
  return (
    <div className="es-detail">
      <div className="es-row">
        <button className="btn btn-secondary" onClick={onBack}>{t('es.back')}</button>
      </div>
      <header className="es-card">
        <div className="es-detail-head">
          <div>
            <div className="es-dim" dir="ltr" style={{ textAlign: isAR ? 'right' : 'left' }}>{r.number}</div>
            <h2 className="es-h2">{r.title}</h2>
            <div className="es-dim">{r.service ? `${r.service.code} · ${nm(r.service, isAR)}` : ''}</div>
            <div className="es-dim">{fill(t('es.detail.opened_by'), { name: personName(r.requester, isAR), date: day(r.createdAt) })}</div>
            {r.onBehalfOf && <div className="es-dim">{t('es.detail.on_behalf')}: {[r.onBehalfOf.name, r.onBehalfOf.organization, r.onBehalfOf.email, r.onBehalfOf.phone].filter(Boolean).join(' · ')}</div>}
          </div>
          <div className="es-tags">
            <span className={`es-badge es-big ${categoryClass(r.statusCategory)}`}>{isAR ? r.statusNameAr : r.statusNameEn}</span>
            <span className="es-badge es-neutral">{t(`es.priority.${r.priority}`)}</span>
            {r.dueAt && <span className={`es-badge ${r.overdue ? 'es-bad' : 'es-neutral'}`}>{r.overdue ? t('es.overdue') + ' · ' : ''}{fill(t('es.detail.due'), { date: day(r.dueAt) })}</span>}
          </div>
        </div>
        {r.workflowOutdated && <p className="es-dim">{t('es.detail.outdated')}</p>}
      </header>

      <section className="es-card">
        <h3>{t('es.detail.path')}</h3>
        {r.path.some(p => p.process) ? <ProcessPath path={r.path} /> : (
          <ol className="es-path">
            {r.path.map(p => <li key={p.code} className={`es-path-${p.state.toLowerCase()}`} aria-current={p.state === 'CURRENT' ? 'step' : undefined}>{isAR ? p.nameAr : p.nameEn}</li>)}
          </ol>
        )}
      </section>

      <ChangeFootprint requestId={r.id} key={`${r.id}-${r.status}`} />

      <section className="es-card">
        <h3>{t('es.detail.actions')}</h3>
        {finished ? <p className="es-dim">{t('es.detail.finished')}</p> : !r.actions.length ? <p className="es-dim">{t('es.detail.no_actions')}</p> : (
          <div className="es-row">
            {r.actions.map(a => (
              <button key={a.code} className={`btn ${a.code === 'REJECT' || a.code === 'CANCEL' ? 'btn-secondary' : 'btn-primary'} ${action?.code === a.code ? 'es-selected' : ''}`} onClick={() => choose(action?.code === a.code ? null : a)}>
                {nm(a, isAR)}
              </button>
            ))}
          </div>
        )}
        {action && (
          <form className="es-form es-step-form" onSubmit={take}>
            <p className="es-dim es-wide">{fill(t('es.detail.performed_by'), { who: t(`es.performer.${action.performer}`) })} → {nm(r.path.find(p => p.code === action.to) || { nameAr: action.to, nameEn: action.to }, isAR)}</p>
            <InputFields inputs={action.inputs} values={values} files={files} idPrefix={`es-step-${action.code}`}
              onValue={(k, v) => setValues(x => ({ ...x, [k]: v }))} onFile={(k, f) => setFiles(x => ({ ...x, [k]: f }))} />
            <div className="form-group es-wide">
              <label className="form-label" htmlFor="es-step-comment">{action.commentRequired ? t('es.detail.comment_required') : t('es.detail.comment')}</label>
              <textarea id="es-step-comment" className="form-input" rows={3} required={action.commentRequired} value={comment} onChange={e => setComment(e.target.value)} />
            </div>
            <div className="es-row es-wide">
              <button type="submit" className="btn btn-primary" disabled={busy}>{t('es.detail.take_step')}: {nm(action, isAR)}</button>
              <button type="button" className="btn btn-secondary" onClick={() => choose(null)}>{t('es.cancel')}</button>
            </div>
          </form>
        )}
        <ErrorBox error={error} t={t} />
      </section>

      <div className="es-two">
        <section className="es-card">
          {r.description && (<><h3>{t('es.detail.description')}</h3><p className="es-pre">{r.description}</p></>)}
          {imported && <p className="es-dim" role="note">{fill(t('es.detail.imported'), { source: imported.source || '' })} <HelpTip text={t('es.detail.imported_help')} /></p>}
          {shownValues.length > 0 && (
            <>
              <h3>{t('es.detail.values')}</h3>
              <dl className="es-dl">{shownValues.map(([k, v]) => <div key={k}><dt>{inputLabel(k)}</dt><dd>{String(v)}</dd></div>)}</dl>
            </>
          )}
          <h3>{t('es.detail.files')}</h3>
          {!r.files.length ? <p className="es-dim">{t('es.detail.no_files')}</p> : (
            <ul className="es-list">
              {r.files.map(f => (
                <li key={f.id}>
                  <button className="es-link" onClick={() => easvcApi.download(r.id, f).catch(setError)}>{f.fileName}</button>
                  <span className="es-dim"> · {f.inputKey ? inputLabel(f.inputKey) : ''} · {personName(f.uploadedBy, isAR)} · <span dir="ltr">{day(f.createdAt)}</span></span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="es-card">
          {canAssign && (
            <div className="form-group">
              <label className="form-label" htmlFor="es-assignee">{t('es.detail.assignee')}</label>
              <select id="es-assignee" className="form-input" value={r.assigneeUserId || ''} disabled={busy || !r.canAssign} onChange={e => run(() => easvcApi.assign(r.id, e.target.value || null))}>
                <option value="">{t('es.detail.unassigned')}</option>
                {people.map(p => <option key={p.id} value={p.id}>{isAR && p.nameAr ? p.nameAr : p.name}</option>)}
              </select>
            </div>
          )}
          {!canAssign && <p className="es-dim">{t('es.detail.assignee')}: {r.assignee ? personName(r.assignee, isAR) : t('es.detail.unassigned')}</p>}

          {!!r.admCycles?.length && (
            <div className="es-sync">
              <h4>{t('es.detail.adm_cycles')}</h4>
              <ul className="es-list">
                {r.admCycles.map(c => (
                  <li key={c.id}>
                    <a href={`/adm-cycles?cycle=${encodeURIComponent(c.id)}`}>{c.code} · {c.name}</a>
                    {!!c.requirements?.length && (
                      <ul className="es-list es-dim">
                        {c.requirements.map(q => <li key={q.requirement}><strong>{t('es.detail.serves_requirement')}: </strong><span dir="auto">{q.requirement}</span> · {t(`ac.rs.st.${q.status}`)}</li>)}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {(r.sync.status !== 'NOT_SYNCED' || r.canSync) && (
            <div className="es-sync">
              <h4>{t('es.detail.sync')}</h4>
              <span className={`es-badge ${r.sync.status === 'SYNCED' ? 'es-good' : r.sync.status === 'FAILED' ? 'es-bad' : 'es-neutral'}`}>{t(`es.sync.${r.sync.status}`)}</span>
              {r.sync.key && r.sync.url && <a className="es-ms" href={r.sync.url} target="_blank" rel="noreferrer">{t('es.detail.open_jira')} ({r.sync.key})</a>}
              {r.sync.error && <p className="es-dim">{r.sync.error}</p>}
              {r.canSync && r.sync.status !== 'NOT_SYNCED' && <div><button className="btn btn-secondary" disabled={busy} onClick={() => run(() => easvcApi.sync(r.id))}>{t('es.detail.sync_now')}</button></div>}
            </div>
          )}

          {r.satisfaction !== null && <p><strong>{fill(t('es.detail.rating'), { n: r.satisfaction })}</strong>{r.feedback ? ` · ${r.feedback}` : ''}</p>}
          {r.canRate && (
            <form className="es-rate" onSubmit={e => { e.preventDefault(); run(() => easvcApi.rate(r.id, rating, feedback)) }}>
              <h4>{t('es.detail.rate')}</h4>
              <p className="es-dim">{t('es.detail.rate_help')}</p>
              <div className="es-stars" role="radiogroup" aria-label={t('es.detail.rate')}>
                {[1, 2, 3, 4, 5].map(n => (
                  <label key={n} className="es-star"><input type="radio" name="es-rating" value={n} checked={rating === n} onChange={() => setRating(n)} /> {n}</label>
                ))}
              </div>
              <label className="form-label" htmlFor="es-feedback">{t('es.detail.feedback')}</label>
              <textarea id="es-feedback" className="form-input" rows={2} value={feedback} onChange={e => setFeedback(e.target.value)} />
              <button type="submit" className="btn btn-primary" disabled={busy}>{t('es.detail.send_rating')}</button>
            </form>
          )}
        </section>
      </div>

      <section className="es-card">
        <h3>{t('es.detail.history')}</h3>
        <ol className="es-history">
          {r.history.map(h => (
            <li key={h.id}>
              <div><strong>{h.transition ? nm(h.transition, isAR) : t(`es.history.${h.kind}`)}</strong>{h.toStatus && <span className="es-dim"> → {isAR ? h.toStatusNameAr : h.toStatusNameEn}</span>}</div>
              {h.recorded && h.performedBy ? (
                <div className="es-dim">
                  <span className="es-badge">{t('es.history.recorded_badge')}</span>{' '}
                  {stepPerson(h.performedBy, isAR)} · <span dir="ltr">{h.createdAt.slice(0, 10)}</span>
                  {!!h.participants?.length && <div>{t('es.history.with')}: {h.participants.map(p => stepPerson(p, isAR)).join('، ')}</div>}
                </div>
              ) : (
                <div className="es-dim">{personName(h.actor, isAR)} · <span dir="ltr">{h.createdAt.slice(0, 16).replace('T', ' ')}</span></div>
              )}
              {h.comment && <p className="es-pre">{h.comment}</p>}
            </li>
          ))}
        </ol>
        {r.canComment && !finished && (
          <form className="es-comment" onSubmit={async e => { e.preventDefault(); if (await run(() => easvcApi.comment(r.id, note))) setNote('') }}>
            <label className="form-label" htmlFor="es-note">{t('es.detail.add_comment')}</label>
            <textarea id="es-note" className="form-input" rows={2} value={note} onChange={e => setNote(e.target.value)} />
            <button type="submit" className="btn btn-secondary" disabled={busy || !note.trim()}>{t('es.detail.send_comment')}</button>
          </form>
        )}
      </section>
    </div>
  )
}
