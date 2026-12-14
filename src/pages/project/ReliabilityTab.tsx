import { useState } from 'react';
import { Segmented } from '../../components/ui';
import { AvailabilityWidget, CapacityWidget } from '../../components/widgets';

export function ReliabilityTab() {
  const [view, setView] = useState<'availability' | 'capacity'>('availability');
  return (
    <>
      <Segmented
        label="Reliability view"
        value={view}
        onChange={setView}
        options={[
          { id: 'availability', label: 'Will it stay up?' },
          { id: 'capacity', label: 'Can it take the traffic?' },
        ]}
      />
      {view === 'availability' ? <AvailabilityWidget /> : <CapacityWidget />}
    </>
  );
}
