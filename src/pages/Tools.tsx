import { AvailabilityWidget, CapacityWidget, NpvWidget, PertWidget } from '../components/widgets';
import { Card } from '../components/ui';

export function Tools() {
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Tools</h1>
          <p className="muted">Each calculator works on its own, without a project.</p>
        </div>
      </div>
      <PertWidget />
      <AvailabilityWidget />
      <CapacityWidget />
      <NpvWidget />
      <Card>
        <h2>LLM / API cost calculator</h2>
        <p className="muted small" style={{ marginTop: 4 }}>
          Planned.
        </p>
      </Card>
    </div>
  );
}
