import { AvailabilityWidget, CapacityWidget, LlmCostWidget, NpvWidget, PertWidget } from '../components/widgets';
import { TOOLS, type ToolId } from './toolList';
import { say, tr } from '../i18n';

export function Tools({ tool }: { tool?: string }) {
  const active: ToolId = TOOLS.find((t) => t.id === tool)?.id ?? 'deadline';
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{say('Tools')}</h1>
          <p className="muted">{say('Quick calculators that work without a project. Nothing you enter here is saved.')}</p>
        </div>
      </div>
      <nav className="filter" aria-label={say('Choose a tool')} style={{ justifySelf: 'start' }}>
        {TOOLS.map((t) => (
          <a key={t.id} href={`#/tools/${t.id}`} aria-current={active === t.id ? 'true' : undefined}>
            {tr(t.label)}
          </a>
        ))}
      </nav>
      {active === 'deadline' && <PertWidget />}
      {active === 'availability' && <AvailabilityWidget />}
      {active === 'capacity' && <CapacityWidget />}
      {active === 'return' && <NpvWidget />}
      {active === 'llm' && <LlmCostWidget />}
    </div>
  );
}
