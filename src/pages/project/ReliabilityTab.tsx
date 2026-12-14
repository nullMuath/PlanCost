import { useState } from 'react';
import { Segmented } from '../../components/ui';
import { AvailabilityWidget, CapacityWidget } from '../../components/widgets';
import { say } from '../../i18n';

export function ReliabilityTab() {
  const [view, setView] = useState<'availability' | 'capacity'>('availability');
  return (
    <>
      <Segmented
        label={say('Reliability view')}
        value={view}
        onChange={setView}
        options={[
          { id: 'availability', label: say('Will it stay up?') },
          { id: 'capacity', label: say('Can it take the traffic?') },
        ]}
      />
      {view === 'availability' ? <AvailabilityWidget /> : <CapacityWidget />}
    </>
  );
}
