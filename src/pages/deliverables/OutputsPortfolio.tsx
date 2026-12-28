import { useCallback, useEffect, useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import { useAuth } from '../../contexts/AuthContext'
import HelpTip from '../../components/HelpTip'
import { ApiError, Completeness, DecidedSection, OutputDetail, OutputGap, OutputVersion, PlanSummary, PlannedActivity, Portfolio, outputsApi } from './deliverablesApi'
import { OUTPUT_KINDS, SECTION_STATUSES } from './outputsStrings'

const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_m, k) => String(vars[k] ?? ''))
const day = (d?: string | null) => (d ? d.slice(0, 10) : '')
const WRITERS = ['ARCHITECT', 'TENANT_ADMIN', 'SUPERADMIN']
const ADMINS = ['TENANT_ADMIN', 'SUPERADMIN']

/** The documents the DGA requires: approval, completeness and gaps per document, and one document in detail. */
export default function OutputsPortfolio({ initialCode }: { initialCode?: string | null }) {
  const { t, isAR } = useLang()
  const [data, setData] = useState<Portfolio | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [code, setCode] = useState<string | null>(initialCode || null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)

  const load = useCallback(() => { outputsApi.portfolio().then(setData).catch(e => setError(e.message)) }, [])
  useEffect(() => { load() }, [load])

  if (code) return <OutputDetailView code={code} onBack={() => { setCode(null); load() }} />
  if (error) return <div role="alert" className="dl-error">{t('dout.load_failed')}: {error}</div>
  if (!data) return <div>{t('dout.loading')}</div>

  const s = data.summary
  return (
    <div className="do-wrap">
      <div className="do-head">
        <div>
          <h2 className="do-title">{t('dout.title')} <HelpTip text={t('dout.help')} /></h2>
          <p className="dl-subtitle">{t('dout.subtitle')}</p>
        </div>
        <div className="dl-actions">
          <button className="btn btn-secondary" onClick={() => outputsApi.downloadRegister(isAR ? 'AR' : 'EN')
            .then(name => setNote({ ok: true, text: fill(t('dout.downloaded'), { name }) }))
            .catch(e => setNote({ ok: false, text: `${t('dout.failed')}: ${e.message}` }))}>{t('dout.register')}</button>
          <HelpTip text={t('dout.register_help')} />
        </div>
      </div>
      {note && <div role="status" className={note.ok ? 'dl-ok' : 'dl-error'}>{note.text}</div>}
      <div className="stat-grid-5 do-tiles">
        <Tile label={t('dout.tile.total')} value={s.total} />
        <Tile label={t('dout.tile.approved')} value={s.approved} tone="ok" />
        <Tile label={t('dout.tile.in_progress')} value={s.inProgress} tone="warn" />
        <Tile label={t('dout.tile.not_started')} value={s.notStarted} tone="bad" />
        <Tile label={t('dout.tile.avg')} value={s.averageCompleteness === null ? '—' : `${s.averageCompleteness}%`} />
      </div>
      {typeof s.planned === 'number' && (
        <p className="do-plan-line" data-testid="plan-line">
          {fill(t('dout.plan.line'), { n: s.planned, total: s.total })}
          {s.planOverdue ? <span className="do-badge do-state-not_started">{fill(t('dout.plan.overdue_n'), { n: s.planOverdue })}</span> : null}
          <HelpTip text={t('dout.plan.help')} />
        </p>
      )}
      {OUTPUT_KINDS.filter(k => data.outputs.some(o => (o.kind || 'DOCUMENT') === k)).map(kind => {
        const list = data.outputs.filter(o => (o.kind || 'DOCUMENT') === kind)
        const k = s.byKind?.[kind]
        return (
      <section key={kind} className="do-group" aria-labelledby={`do-kind-${kind}`} data-testid={`group-${kind}`}>
      <h3 id={`do-kind-${kind}`} className="do-h3">{t(`dout.kind.${kind}`)} <span className="do-dim">{k ? fill(t('dout.kind_count'), { approved: k.approved, total: k.total }) : list.length}</span> <HelpTip text={t(`dout.kind_help.${kind}`)} /></h3>
      <div className="do-table-wrap">
        <table className="do-table">
          <thead>
            <tr>
              <th>{t('dout.col.no')}</th><th>{t('dout.col.document')}</th><th>{t('dout.col.approval')}</th><th>{t('dout.col.state')}</th>
              <th>{t('dout.col.version')}</th><th>{t('dout.col.completeness')}</th><th>{t('dout.col.gaps')}</th><th>{t('dout.col.plan')}</th><th><span className="sr-only">{t('dout.open')}</span></th>
            </tr>
          </thead>
          <tbody>
            {list.map(o => (
              <tr key={o.code} data-testid={`output-${o.code}`}>
                <td>{o.no}</td>
                <td><button type="button" className="dl-link do-doc" onClick={() => setCode(o.code)}>{isAR ? o.ar : o.en}</button>{o.annual && <span className="do-badge do-annual">{t('dout.annual')}</span>}</td>
                <td className="do-dim">{isAR ? o.approvalLabel.ar : o.approvalLabel.en}</td>
                <td><span className={`do-badge do-state-${o.state.toLowerCase()}`}>{t(`dout.state.${o.state}`)}</span></td>
                <td dir="ltr">{o.latest ? o.latest.version : '—'}{o.approvedVersion && o.approvedVersion.id !== o.latest?.id ? ` (✓ ${o.approvedVersion.version})` : ''}</td>
                <td><Bar value={o.latest?.completeness?.overall ?? null} /></td>
                <td>{o.gaps.length ? fill(t('dout.gaps_n'), { n: o.gaps.length }) : '✓'}</td>
                <td><PlanCell p={o.plan} /></td>
                <td><button type="button" className="btn btn-secondary btn-sm" onClick={() => setCode(o.code)}>{t('dout.open')}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      </section>
        )
      })}
    </div>
  )
}

function PlanCell({ p }: { p?: PlanSummary | null }) {
  const { t } = useLang()
  if (!p) return <span className="do-dim">{t('dout.plan.none')}</span>
  return (
    <span className="do-plan-cell">
      <span>{p.owners.join('، ') || '—'}</span>
      {p.due && <span className="do-dim" dir="ltr">{fill(t('dout.plan.due'), { date: p.due })}</span>}
      {p.overdue > 0 && <span className="do-badge do-state-not_started">{t('dout.plan.overdue')}</span>}
    </span>
  )
}

function PlanCard({ list }: { list: PlannedActivity[] }) {
  const { t, isAR } = useLang()
  return (
    <section className="do-card" aria-labelledby="do-plan">
      <h3 id="do-plan" className="do-h3">{t('dout.plan.title')} <HelpTip text={t('dout.plan.help')} /></h3>
      {list.length === 0 ? <p className="do-dim">{t('dout.plan.empty')}</p> : (
        <div className="do-table-wrap">
          <table className="do-table">
            <thead><tr><th>{t('dout.plan.activity')}</th><th>{t('dout.plan.owner')}</th><th>{t('dout.plan.reviewer')}</th><th>{t('dout.plan.dates')}</th><th>{t('dout.plan.status')}</th><th>{t('dout.plan.plan')}</th></tr></thead>
            <tbody>
              {list.map((a, i) => (
                <tr key={`${a.planId}-${a.activityId || i}`} data-testid="plan-activity">
                  <td>{a.name}</td>
                  <td>{a.owner || '—'}</td>
                  <td className="do-dim">{a.reviewer || '—'}</td>
                  <td dir="ltr">{a.start || '—'}{a.end && a.end !== a.start ? ` → ${a.end}` : ''}</td>
                  <td>{t(`planlib.act.${a.status}`)}{a.overdue && <span className="do-badge do-state-not_started">{t('dout.plan.overdue')}</span>}</td>
                  <td><a className="dl-link" href={`/ea-planning?plan=${encodeURIComponent(a.planId)}`}>{isAR ? (a.planNameAr || a.planName) : a.planName}</a></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Tile({ label, value, tone }: { label: string; value: string | number; tone?: 'ok' | 'warn' | 'bad' }) {
  return <div className={`do-tile${tone ? ` do-tile-${tone}` : ''}`}><div className="do-tile-value">{value}</div><div className="do-tile-label">{label}</div></div>
}

function Bar({ value }: { value: number | null }) {
  if (value === null) return <span className="do-dim">—</span>
  return (
    <span className="do-bar" role="img" aria-label={`${value}%`}>
      <span className="do-bar-track"><span className={`do-bar-fill ${value === 100 ? 'do-ok' : value >= 60 ? 'do-warn' : 'do-bad'}`} style={{ width: `${value}%` }} /></span>
      <span className="do-bar-num">{value}%</span>
    </span>
  )
}

function CompletenessLine({ c }: { c: Completeness }) {
  const { t } = useLang()
  return (
    <div className="do-complete">
      <Bar value={c.overall} />
      <span className="do-dim">{fill(t('dout.covered_of'), { covered: c.covered, total: c.total })} · {fill(t('dout.completeness_parts'), { c: c.content ?? '—', s: c.structure ?? '—' })}</span>
    </div>
  )
}

function OutputDetailView({ code, onBack }: { code: string; onBack: () => void }) {
  const { t, isAR } = useLang()
  const { user } = useAuth()
  const canWrite = WRITERS.includes(String(user?.role))
  const isAdmin = ADMINS.includes(String(user?.role))
  const [d, setD] = useState<OutputDetail | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null)
  const [approving, setApproving] = useState<OutputVersion | null>(null)

  const load = useCallback(() => { outputsApi.detail(code).then(setD).catch(e => setError(e.message)) }, [code])
  useEffect(() => { load() }, [load])
  const running = !!d?.versions[0] && ['PENDING', 'RUNNING'].includes(d.versions[0].assessmentStatus)
  useEffect(() => {
    if (!running) return
    const h = setInterval(load, 4000)
    return () => clearInterval(h)
  }, [running, load])

  const act = async (task: () => Promise<unknown>, done?: (r: any) => string | null) => {
    try { const r = await task(); const text = done ? done(r) : null; if (text) setNote({ ok: true, text }); load() }
    catch (e: any) { setNote({ ok: false, text: `${t('dout.failed')}: ${e.message}` }) }
  }

  if (error) return <div role="alert" className="dl-error">{t('dout.load_failed')}: {error}</div>
  if (!d) return <div>{t('dout.loading')}</div>
  const o = d.output
  const latest = d.versions[0] || null
  const labels = new Map(o.sections.map(s => [s.key, s]))

  return (
    <div className="do-wrap">
      <button type="button" className="dl-link" onClick={onBack}>{isAR ? '→' : '←'} {t('dout.back')}</button>
      <div className="do-card do-detail-head">
        <h2 className="do-title"><span className="dl-number">{o.no}</span> {isAR ? o.ar : o.en}</h2>
        <div className="do-facts">
          <div><span className="do-dim">{t('dout.required_approval')}: </span><strong>{isAR ? o.approvalLabel.ar : o.approvalLabel.en}</strong></div>
          <div className="do-dim">{t('dout.approval_rule')}</div>
          {o.sources?.length > 0 && <div><span className="do-dim">{t('dout.sources')}: </span>{o.sources.map((s, i) => <a key={i} className="do-src" href={s.route}>{isAR ? s.ar : s.en}</a>)}</div>}
          {o.partialSource && <div className="do-warnline">{t('dout.partial_source')}</div>}
          {!o.sections.some(s => !s.key.startsWith('STRUCT_')) && <div className="do-dim">{t('dout.no_content_list')}</div>}
        </div>
        {latest?.completeness && <CompletenessLine c={latest.completeness} />}
      </div>
      {note && <div role="status" className={note.ok ? 'dl-ok' : 'dl-error'}>{note.text}</div>}

      <PlanCard list={d.plan || []} />

      <section className="do-card" aria-labelledby="do-gaps">
        <h3 id="do-gaps" className="do-h3">{t('dout.gaps_title')} <HelpTip text={t('dout.gaps_help')} /></h3>
        {d.gaps.length === 0 ? <p className="dl-ok">{t('dout.gaps_none')}</p> : (
          <ul className="do-gaps">
            {d.gaps.map(g => <GapRow key={g.key} g={g} />)}
          </ul>
        )}
      </section>

      {latest && (
        <section className="do-card" aria-labelledby="do-sections">
          <h3 id="do-sections" className="do-h3">{fill(t('dout.sections_title'), { v: latest.version })} <HelpTip text={t('dout.sections_help')} /></h3>
          <div className={`do-assess do-assess-${latest.assessmentStatus.toLowerCase()}`} role="status">
            {t(`dout.assess.${latest.assessmentStatus}`)}{latest.assessmentError ? ` - ${latest.assessmentError}` : ''}
          </div>
          {latest.limitations.length > 0 && <ul className="do-limits">{latest.limitations.map(l => <li key={l}>{t(`dout.limit.${l}`)}</li>)}</ul>}
          {latest.sections && (
            <div className="do-table-wrap">
              <table className="do-table">
                <thead><tr><th>{t('dout.col.section')}</th><th>{t('dout.col.status')}</th><th>{t('dout.col.pages')}</th><th>{t('dout.col.evidence')}</th>{canWrite && <th><span className="sr-only">{t('dout.set_status')}</span></th>}</tr></thead>
                <tbody>
                  {latest.sections.map(s => (
                    <SectionRow key={s.key} s={s} label={(() => { const l = labels.get(s.key); return l ? (isAR ? l.ar : l.en) : s.key })()} canWrite={canWrite}
                      onSave={(status, reason) => act(() => outputsApi.setSection(latest.id, s.key, status, reason))} />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {canWrite && <UploadForm code={code} onDone={(v) => { setNote({ ok: true, text: `${t('dout.assess.RUNNING')} (${v.version})` }); load() }} />}

      <section className="do-card" aria-labelledby="do-versions">
        <h3 id="do-versions" className="do-h3">{t('dout.versions_title')} <HelpTip text={t('dout.versions_help')} /></h3>
        {d.versions.length === 0 ? <p className="do-dim">{t('dout.v.none')}</p> : (
          <ul className="do-versions">
            {d.versions.map(v => (
              <li key={v.id} className="do-version" data-testid={`version-${v.version}`}>
                <div className="do-version-head">
                  <strong dir="ltr">{v.version}</strong>
                  <span className={`do-badge do-v-${v.status.toLowerCase()}`}>{t(`dout.v.status.${v.status}`)}</span>
                  {v.completeness && <Bar value={v.completeness.overall} />}
                </div>
                <div className="do-dim">
                  {v.fileName}{v.pageCount ? ` · ${fill(t('dout.v.pages'), { n: v.pageCount })}` : ''}
                  {v.issuedAt ? ` · ${t('dout.v.issued')}: ${day(v.issuedAt)}` : ''} · {t('dout.v.uploaded')}: {day(v.createdAt)}
                </div>
                {v.status === 'APPROVED' && <div className="dl-ok">{fill(t('dout.v.approved_on'), { date: day(v.approvedAt), by: v.approvedBy || '' })}{v.approvalNote ? ` - ${v.approvalNote}` : ''}</div>}
                {v.notes && <div className="do-notes">{v.notes}</div>}
                <div className="do-version-actions">
                  <button className="btn btn-secondary btn-sm" onClick={() => act(() => outputsApi.downloadVersion(v.id, v.fileName), n => fill(t('dout.downloaded'), { name: n }))}>{t('dout.v.download')}</button>
                  {v.hasApprovalFile && <button className="btn btn-secondary btn-sm" onClick={() => act(() => outputsApi.downloadMinutes(v.id), n => fill(t('dout.downloaded'), { name: n }))}>{t('dout.v.minutes')}</button>}
                  {canWrite && v.status === 'DRAFT' && <button className="btn btn-primary btn-sm" onClick={() => setApproving(v)}>{t('dout.v.approve')}</button>}
                  {canWrite && v.status === 'APPROVED' && <button className="btn btn-secondary btn-sm" onClick={() => { if (window.confirm(t('dout.v.revoke_confirm'))) act(() => outputsApi.revokeApproval(v.id)) }}>{t('dout.v.revoke')}</button>}
                  {canWrite && <button className="btn btn-secondary btn-sm" disabled={['PENDING', 'RUNNING'].includes(v.assessmentStatus)} onClick={() => act(() => outputsApi.reassess(v.id))}>{t('dout.v.reassess')}</button>}
                  {isAdmin && <button className="btn btn-secondary btn-sm do-danger" onClick={() => { if (window.confirm(t('dout.v.delete_confirm'))) act(() => outputsApi.remove(v.id)) }}>{t('dout.v.delete')}</button>}
                </div>
                {approving?.id === v.id && <ApprovalForm v={v} approver={isAR ? o.approvalLabel.ar : o.approvalLabel.en} onCancel={() => setApproving(null)} onDone={() => { setApproving(null); load() }} />}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}

function GapRow({ g }: { g: OutputGap }) {
  const { t, isAR } = useLang()
  return (
    <li className={`do-gap do-gap-${g.kind.toLowerCase()}`}>
      <div className="do-gap-what">{isAR ? g.ar : g.en}</div>
      <div className="do-gap-how">{isAR ? g.closeAr : g.closeEn}{g.route && <> <a className="do-src" href={g.route}>{t('dout.go_to')} {isAR ? '←' : '→'}</a></>}</div>
    </li>
  )
}

function SectionRow({ s, label, canWrite, onSave }: { s: DecidedSection; label: string; canWrite: boolean; onSave: (status: string, reason?: string) => Promise<void> }) {
  const { t } = useLang()
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState<string>(s.status)
  const [reason, setReason] = useState('')
  const [err, setErr] = useState<string | null>(null)
  const id = `do-sec-${s.key}`
  return (
    <tr data-testid={`section-${s.key}`}>
      <td>{label}</td>
      <td><span className={`do-badge do-st-${s.status.toLowerCase()}`}>{t(`dout.status.${s.status}`)}</span><div className="do-basis">{t(`dout.basis.${s.basis}`)}</div></td>
      <td dir="ltr">{s.pages.length ? s.pages.join(', ') : '—'}</td>
      <td className="do-evidence">{s.quote && <q>{s.quote}</q>}{s.note && <div>{s.note}</div>}</td>
      {canWrite && (
        <td>
          {!editing ? <button type="button" className="dl-link" onClick={() => setEditing(true)}>{t('dout.set_status')}</button> : (
            <div className="do-edit">
              <label className="sr-only" htmlFor={`${id}-status`}>{t('dout.col.status')}</label>
              <select id={`${id}-status`} className="form-input" value={status} onChange={e => setStatus(e.target.value)}>
                {SECTION_STATUSES.map(x => <option key={x} value={x}>{t(`dout.status.${x}`)}</option>)}
              </select>
              <label className="sr-only" htmlFor={`${id}-reason`}>{t('dout.reason')}</label>
              <input id={`${id}-reason`} className="form-input" placeholder={t('dout.reason')} value={reason} onChange={e => setReason(e.target.value)} />
              {err && <div className="dl-error">{err}</div>}
              <div className="do-edit-actions">
                <button type="button" className="btn btn-primary btn-sm" onClick={() => { if (!reason.trim()) { setErr(t('dout.reason_required')); return } onSave(status, reason.trim()).then(() => setEditing(false)) }}>{t('dout.save')}</button>
                {s.basis === 'PERSON' && <button type="button" className="btn btn-secondary btn-sm" onClick={() => onSave('CLEAR').then(() => setEditing(false))}>{t('dout.clear')}</button>}
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(false)}>{t('dout.cancel')}</button>
              </div>
            </div>
          )}
        </td>
      )}
    </tr>
  )
}

function UploadForm({ code, onDone }: { code: string; onDone: (v: OutputVersion) => void }) {
  const { t } = useLang()
  const [file, setFile] = useState<File | null>(null)
  const [version, setVersion] = useState('')
  const [issuedAt, setIssuedAt] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!file || !version.trim()) return
    setBusy(true); setErr(null)
    try { const v = await outputsApi.upload(code, file, { version: version.trim(), issuedAt, notes }); setFile(null); setVersion(''); setNotes(''); onDone(v) }
    catch (e: any) { setErr(e.message) } finally { setBusy(false) }
  }
  return (
    <section className="do-card" aria-labelledby="do-upload">
      <h3 id="do-upload" className="do-h3">{t('dout.upload_title')} <HelpTip text={t('dout.upload_help')} /></h3>
      <form className="do-form" onSubmit={submit}>
        <div className="form-group"><label className="form-label" htmlFor="do-file">{t('dout.f.file')}</label>
          <input id="do-file" type="file" className="form-input" accept=".pptx,.pdf,.docx,.xlsx" onChange={e => setFile(e.target.files?.[0] || null)} /></div>
        <div className="form-group"><label className="form-label" htmlFor="do-version">{t('dout.f.version')}</label>
          <input id="do-version" className="form-input" dir="ltr" value={version} onChange={e => setVersion(e.target.value)} /></div>
        <div className="form-group"><label className="form-label" htmlFor="do-issued">{t('dout.f.issued')}</label>
          <input id="do-issued" type="date" className="form-input" value={issuedAt} onChange={e => setIssuedAt(e.target.value)} /></div>
        <div className="form-group do-wide"><label className="form-label" htmlFor="do-notes">{t('dout.f.notes')}</label>
          <input id="do-notes" className="form-input" value={notes} onChange={e => setNotes(e.target.value)} /></div>
        <div className="do-wide"><button type="submit" className="btn btn-primary" disabled={busy || !file || !version.trim()}>{busy ? t('dout.uploading') : t('dout.f.upload')}</button></div>
        {err && <div role="alert" className="dl-error do-wide">{t('dout.failed')}: {err}</div>}
      </form>
    </section>
  )
}

function ApprovalForm({ v, approver, onCancel, onDone }: { v: OutputVersion; approver: string; onCancel: () => void; onDone: () => void }) {
  const { t } = useLang()
  const [file, setFile] = useState<File | null>(null)
  const [approvedAt, setApprovedAt] = useState('')
  const [approvedBy, setApprovedBy] = useState(approver)
  const [note, setNote] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [notNamed, setNotNamed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const id = `do-a-${v.id}`
  const submit = async (ev: React.FormEvent) => {
    ev.preventDefault()
    if (!file) return
    setBusy(true); setErr(null)
    try { await outputsApi.approve(v.id, file, { approvedAt, approvedBy, note, confirmNamed: confirm }); onDone() }
    catch (e: any) { if (e instanceof ApiError && e.code === 'MINUTES_DO_NOT_NAME_DOCUMENT') setNotNamed(true); else setErr(e.message) }
    finally { setBusy(false) }
  }
  return (
    <form className="do-form do-approve" onSubmit={submit} aria-label={fill(t('dout.a.title'), { v: v.version })}>
      <div className="do-wide do-h4">{fill(t('dout.a.title'), { v: v.version })} <HelpTip text={t('dout.a.help')} /></div>
      <div className="form-group do-wide"><label className="form-label" htmlFor={`${id}-file`}>{t('dout.a.file')}</label>
        <input id={`${id}-file`} type="file" className="form-input" accept=".pdf,.docx,.png,.jpg,.jpeg" onChange={e => { setFile(e.target.files?.[0] || null); setNotNamed(false) }} /></div>
      <div className="form-group"><label className="form-label" htmlFor={`${id}-date`}>{t('dout.a.date')}</label>
        <input id={`${id}-date`} type="date" className="form-input" value={approvedAt} onChange={e => setApprovedAt(e.target.value)} /></div>
      <div className="form-group"><label className="form-label" htmlFor={`${id}-by`}>{t('dout.a.by')}</label>
        <input id={`${id}-by`} className="form-input" value={approvedBy} onChange={e => setApprovedBy(e.target.value)} /></div>
      <div className="form-group do-wide"><label className="form-label" htmlFor={`${id}-note`}>{t('dout.a.note')}</label>
        <input id={`${id}-note`} className="form-input" value={note} onChange={e => setNote(e.target.value)} /></div>
      {notNamed && <div role="alert" className="do-warnline do-wide">{t('dout.a.not_named')}</div>}
      {notNamed && <div className="do-wide do-check"><input id={`${id}-confirm`} type="checkbox" checked={confirm} onChange={e => setConfirm(e.target.checked)} /><label htmlFor={`${id}-confirm`}>{t('dout.a.confirm')}</label></div>}
      {err && <div role="alert" className="dl-error do-wide">{t('dout.failed')}: {err}</div>}
      <div className="do-wide do-edit-actions">
        <button type="submit" className="btn btn-primary btn-sm" disabled={busy || !file || (notNamed && !confirm)}>{t('dout.a.submit')}</button>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onCancel}>{t('dout.cancel')}</button>
      </div>
    </form>
  )
}
