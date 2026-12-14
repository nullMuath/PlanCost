import { useEffect, useState } from 'react';
import { suggestRisks, type Sourced } from '../../ai/client';
import type { RiskIdea, Suggestion } from '../../ai/types';
import { registerTotals, riskExposure, type ProjectEstimate, type Risk } from '../../engine';
import { updateProject, type StoredProject } from '../../data/store';
import { AiLabel, ChartCard } from '../../components/ui';
import { AiTrace } from '../../components/AiTrace';
import { RiskRows } from '../../components/RiskRows';
import { Icon } from '../../components/icons';
import { money, pct } from '../../components/format';
import { toast } from '../../components/uiState';
import { say, textDir, tr } from '../../i18n';

export function RisksTab({ project, estimate }: { project: StoredProject; estimate: ProjectEstimate }) {
  const [draft, setDraft] = useState<Risk[] | null>(null);
  const [ideas, setIdeas] = useState<Sourced<Suggestion<RiskIdea>[]> | null>(null);
  const [busy, setBusy] = useState(false);
  const { rows, total } = draft ? registerTotals(draft) : estimate.riskRegister;

  // The list changed elsewhere, for example through the assistant: show the saved one.
  useEffect(() => setDraft(null), [project.risks]);

  const add = (idea: Suggestion<RiskIdea>) => {
    const risks = [...project.risks, { id: `r${Date.now().toString(36)}`, ...idea.value }];
    toast(say('Risk added'), updateProject(project.id, { risks }));
    setIdeas((x) => x && { ...x, value: x.value.filter((i) => i !== idea) });
  };

  async function suggest() {
    setBusy(true);
    try {
      setIdeas(await suggestRisks(project));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <ChartCard
        title={say('Risk register')}
        subtitle={say('Total exposure {0}. That is a reasonable reserve to keep aside.', money(total))}
        steps={rows.map((r) => ({ ...riskExposure(r.probability, r.cost).steps[0], label: r.name || say('Unnamed risk') }))}
        explain={rows.length ? { topic: 'risks', context: { total } } : undefined}
        extra={
          !draft && (
            <button className="btn btn-sm" onClick={() => setDraft(project.risks.map((r) => ({ ...r })))}>
              <Icon name="edit" />{' '}{say('Edit risks')}</button>
          )
        }
      >
        {draft ? (
          <>
            <RiskRows risks={draft} onChange={setDraft} />
            <div className="row" style={{ marginTop: 18, justifyContent: 'flex-end' }}>
              <button className="btn btn-ghost" onClick={() => setDraft(null)}>{say('Cancel')}</button>
              <button
                className="btn btn-primary"
                onClick={() => {
                  toast(say('Risks saved'), updateProject(project.id, { risks: draft.filter((r) => r.name.trim()) }));
                  setDraft(null);
                }}
              >{say('Save risks')}</button>
            </div>
          </>
        ) : rows.length === 0 ? (
          <p className="muted">{say('No risks yet. Suggest some below, or add your own with “Edit risks”.')}</p>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>{say('Risk')}</th>
                  <th className="num">{say('Probability')}</th>
                  <th className="num">{say('Cost if it happens')}</th>
                  <th className="num">{say('Exposure')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} data-field={`risk:${r.name}`}>
                    <td>{r.name}</td>
                    <td className="num">{pct(r.probability)}</td>
                    <td className="num">{money(r.cost)}</td>
                    <td className="num">
                      <strong>{money(r.exposure)}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </ChartCard>

      {!draft && (
        <section className="explain" style={{ margin: 0, padding: 20 }} aria-live="polite">
          <div className="row spread">
            <div>
              <AiLabel>{say('Risk ideas')}</AiLabel>
              <p>{ideas ? (ideas.value.length ? say('Add the ones that apply. You can change the numbers afterwards.') : say('No further ideas for this project.')) : say('Look for risks this project may have missed, based on its description.')}</p>
            </div>
            {!ideas && (
              <button className="btn" onClick={() => void suggest()} disabled={busy}>
                {busy ? say('Looking…') : say('Suggest risks')}
              </button>
            )}
          </div>
          {ideas?.note && (
            <p className="notice" style={{ marginTop: 12 }}>
              {tr(ideas.note)}
            </p>
          )}
          {ideas && ideas.value.length > 0 && (
            <div style={{ marginTop: 12 }}>
              {ideas.value.map((i) => (
                <div className="suggested" key={i.value.name}>
                  <div>
                    <strong>{i.value.name}</strong>
                    <p className="reason">
                      <span dir={textDir(tr(i.reason))}>{tr(i.reason)}</span> {i.evidence && <q dir={textDir(i.evidence)}>{i.evidence}</q>}
                    </p>
                    <p className="small num">
                      {say('{0} likely, {1} if it happens', pct(i.value.probability), money(i.value.cost))}</p>
                  </div>
                  <button className="btn btn-sm" onClick={() => add(i)} aria-label={say('Add {0}', i.value.name)}>
                    <Icon name="plus" />{' '}{say('Add')}</button>
                </div>
              ))}
            </div>
          )}
          {ideas && <AiTrace source={ideas.source} trace={ideas.trace} />}
        </section>
      )}
    </>
  );
}
