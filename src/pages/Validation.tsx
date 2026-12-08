import { useMemo } from 'react';
import { DEFAULT_TOLERANCE, matches, runValidation } from '../engine';
import { Card, StatusBadge } from '../components/ui';

function show(v: number) {
  const a = Math.abs(v);
  const digits = a >= 1000 ? 0 : a >= 10 ? 2 : 4;
  return v.toLocaleString('en-US', { maximumFractionDigits: digits }).replace(/^-/, '−');
}

function withUnit(v: number, unit?: string) {
  if (unit === '$') return (v < 0 ? '−$' : '$') + show(Math.abs(v));
  return unit ? `${show(v)} ${unit}` : show(v);
}

export function Validation() {
  const cases = useMemo(() => runValidation(), []);
  const all = cases.flatMap((c) => c.checks);
  const passed = all.filter(matches).length;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Validation</h1>
          <p className="muted">
            Reference cases with known answers, recalculated live by the engine. Tolerance {DEFAULT_TOLERANCE * 100}%.
          </p>
        </div>
        <StatusBadge tone={passed === all.length ? 'good' : 'bad'}>
          {passed} of {all.length} checks match
        </StatusBadge>
      </div>
      <Card>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Case</th>
                <th>Check</th>
                <th className="num">Expected</th>
                <th className="num">Got</th>
                <th>Match</th>
              </tr>
            </thead>
            <tbody>
              {cases.map((c) =>
                c.checks.map((k, i) => {
                  const ok = matches(k);
                  return (
                    <tr key={`${c.id}-${i}`}>
                      <td>{i === 0 ? c.id : ''}</td>
                      <td>
                        {i === 0 && (
                          <>
                            {c.title}
                            <div className="muted small">{c.area}</div>
                          </>
                        )}
                      </td>
                      <td>{k.label}</td>
                      <td className="num">{withUnit(k.expected, k.unit)}</td>
                      <td className="num">{withUnit(k.got, k.unit)}</td>
                      <td>
                        <StatusBadge tone={ok ? 'good' : 'bad'}>{ok ? 'Match' : 'No match'}</StatusBadge>
                      </td>
                    </tr>
                  );
                }),
              )}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
