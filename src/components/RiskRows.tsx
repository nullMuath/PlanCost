import { riskExposure, type Risk } from '../engine';
import type { RiskIdea, Suggestion } from '../ai/types';
import { money } from './format';
import { Icon } from './icons';
import { NumberField } from './ui';
import { say } from '../i18n';

/** Editable list of risks. Suggested ones say why they matter to this project. */
export function RiskRows({ risks, suggested, onChange }: { risks: Risk[]; suggested?: Suggestion<RiskIdea>[]; onChange: (r: Risk[]) => void }) {
  const update = (id: string, patch: Partial<Risk>) => onChange(risks.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  return (
    <>
      {risks.map((r) => {
        const s = suggested?.find((x) => x.value.name === r.name);
        const same = s && s.value.probability === r.probability && s.value.cost === r.cost;
        return (
        <div key={r.id} className="risk-row">
          <div className="field">
            <label htmlFor={`risk-${r.id}`}>{say('Risk')}</label>
            <input id={`risk-${r.id}`} className="input" dir="auto" value={r.name} onChange={(e) => update(r.id, { name: e.target.value })} />
          </div>
          <NumberField label={say('Probability')} suffix="%" value={Math.round(r.probability * 100)} min={0} max={100} step={5} onChange={(v) => update(r.id, { probability: Math.min(1, Math.max(0, v / 100)) })} />
          <NumberField label={say('Cost')} suffix="$" value={r.cost} min={0} step={1000} onChange={(v) => update(r.id, { cost: Math.max(0, v) })} />
          <div className="exposure num" title={say('Exposure: probability × cost')}>
            {money(riskExposure(r.probability, r.cost).value)}
          </div>
          <button type="button" className="btn btn-ghost btn-icon" aria-label={r.name ? say('Remove {0}', r.name) : say('Remove this risk')} onClick={() => onChange(risks.filter((x) => x.id !== r.id))}>
            <Icon name="trash" />
          </button>
          {s && (
            <p className="reason">
              <span className={`origin ${same ? '' : 'mine'}`}>{same ? say('Suggested') : say('Changed by you')}</span> {s.reason}
            </p>
          )}
        </div>
        );
      })}
      <button type="button" className="btn btn-sm" style={{ marginTop: 14 }} onClick={() => onChange([...risks, { id: `r${Date.now().toString(36)}`, name: '', probability: 0.3, cost: 20000 }])}>
        <Icon name="plus" />{' '}{say('Add a risk')}</button>
    </>
  );
}
