import { riskExposure, type ProjectEstimate, type ProjectInput } from '../../engine';
import { ChartCard } from '../../components/ui';
import { money, pct } from '../../components/format';

interface Props {
  project: ProjectInput;
  estimate: ProjectEstimate;
}

export function RisksTab({ estimate }: Props) {
  const { rows, total } = estimate.riskRegister;
  return (
    <ChartCard
      title="Risk register"
      subtitle="Sorted by exposure. RE = probability × cost."
      steps={rows.map((r) => ({ ...riskExposure(r.probability, r.cost).steps[0], label: r.name }))}
      explain={{ topic: 'risks', context: { total } }}
    >
      {rows.length === 0 ? (
        <p className="empty">No risks recorded.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Risk</th>
                <th className="num">Probability</th>
                <th className="num">Cost if it happens</th>
                <th className="num">Exposure</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.id}>
                  <td>{i + 1}</td>
                  <td>{r.name}</td>
                  <td className="num">{pct(r.probability)}</td>
                  <td className="num">{money(r.cost)}</td>
                  <td className="num">
                    <strong>{money(r.exposure)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td />
                <td>Total exposure (contingency reserve)</td>
                <td />
                <td />
                <td className="num">{money(total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </ChartCard>
  );
}
