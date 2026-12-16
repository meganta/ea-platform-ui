import { useState } from 'react'
import { useLang } from '../../contexts/LangContext'
import HelpTip from '../../components/HelpTip'
import { Cycle, DOMAINS, Options, STAGES, admApi } from './admCyclesApi'
import { ErrorBox } from './shared'

/** Goal chain field with the organization's agreed goals as suggestions (strategic alignment). */
export function GoalField({ id, label, value, onChange, suggestions, disabled }: { id: string; label: string; value: string; onChange: (v: string) => void; suggestions: string[]; disabled?: boolean }) {
  return (
    <div className="ac-field ac-field-wide">
      <label htmlFor={id} className="ac-label">{label}</label>
      <input id={id} className="ac-input" list={`${id}-list`} value={value} disabled={disabled} onChange={e => onChange(e.target.value)} />
      <datalist id={`${id}-list`}>{suggestions.map(s => <option key={s} value={s} />)}</datalist>
    </div>
  )
}

export function ScopeChoice({ domains, stages, onDomains, onStages, disabled }: { domains: string[]; stages: string[]; onDomains: (d: string[]) => void; onStages: (s: string[]) => void; disabled?: boolean }) {
  const { t } = useLang()
  const toggle = (list: string[], x: string) => (list.includes(x) ? list.filter(y => y !== x) : [...list, x])
  return (
    <>
      <fieldset className="ac-fieldset">
        <legend className="ac-label">{t('ac.f.domains')}</legend>
        <div className="ac-checks">
          {DOMAINS.map(d => (
            <label key={d} className="ac-check"><input type="checkbox" checked={domains.includes(d)} disabled={disabled} onChange={() => onDomains(toggle(domains, d))} /> {t(`ac.domain.${d}`)}</label>
          ))}
        </div>
      </fieldset>
      <fieldset className="ac-fieldset">
        <legend className="ac-label">{t('ac.f.stages')}</legend>
        <div className="ac-checks">
          {STAGES.map(s => (
            <label key={s} className="ac-check"><input type="checkbox" checked={s === '1' || stages.includes(s)} disabled={disabled || s === '1'} onChange={() => onStages(toggle(stages, s))} /> {s}. {t(`ac.stage.${s}`)}</label>
          ))}
        </div>
      </fieldset>
    </>
  )
}

export default function CreateCycle({ options, onCancel, onCreated }: { options: Options; onCancel: () => void; onCreated: (c: Cycle) => void }) {
  const { t, isAR } = useLang()
  const [f, setF] = useState({ name: '', code: '', strategicGoal: '', dtGoal: '', eaGoal: '', description: '' })
  const [domains, setDomains] = useState<string[]>([])
  const [stages, setStages] = useState<string[]>(['2', '4', '5', '6'])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<unknown>(null)
  const set = (k: keyof typeof f) => (v: string) => setF(x => ({ ...x, [k]: v }))
  const submit = async () => {
    setBusy(true); setErr(null)
    try { onCreated(await admApi.create({ ...f, code: f.code || undefined, domains, stages })) } catch (e) { setErr(e) } finally { setBusy(false) }
  }
  return (
    <div className="ac-modal-backdrop">
      <div className="ac-modal" role="dialog" aria-modal="true" aria-labelledby="ac-create-title" dir={isAR ? 'rtl' : 'ltr'}>
        <h2 id="ac-create-title" className="ac-card-title">{t('ac.create.title')} <HelpTip text={t('ac.create.help')} /></h2>
        <p className="ac-muted">{t('ac.f.chain_help')}</p>
        <GoalField id="ac-sg" label={t('ac.f.strategicGoal')} value={f.strategicGoal} onChange={set('strategicGoal')} suggestions={options.goals.strategic} />
        <GoalField id="ac-dg" label={t('ac.f.dtGoal')} value={f.dtGoal} onChange={set('dtGoal')} suggestions={options.goals.dt} />
        <GoalField id="ac-eg" label={t('ac.f.eaGoal')} value={f.eaGoal} onChange={set('eaGoal')} suggestions={options.goals.ea} />
        <div className="ac-field ac-field-wide">
          <label htmlFor="ac-name" className="ac-label">{t('ac.f.name')}</label>
          <div className="ac-hint">{t('ac.f.name_help')}</div>
          <input id="ac-name" className="ac-input" value={f.name} onChange={e => set('name')(e.target.value)} />
        </div>
        <div className="ac-field">
          <label htmlFor="ac-code" className="ac-label">{t('ac.f.code')}</label>
          <input id="ac-code" className="ac-input" placeholder="2026-H1" value={f.code} onChange={e => set('code')(e.target.value)} />
        </div>
        <ScopeChoice domains={domains} stages={stages} onDomains={setDomains} onStages={setStages} />
        <ErrorBox error={err} t={t} />
        <div className="ac-actions">
          <button type="button" className="ac-btn ac-btn-primary" disabled={busy} onClick={submit}>{busy ? t('ac.saving') : t('ac.create.submit')}</button>
          <button type="button" className="ac-btn" onClick={onCancel}>{t('ac.cancel')}</button>
        </div>
      </div>
    </div>
  )
}
