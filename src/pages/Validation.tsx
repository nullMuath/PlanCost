import { useMemo } from 'react';
import { DEFAULT_TOLERANCE, matches, runValidation } from '../engine';
import { Card, StatusBadge } from '../components/ui';
import { ltr, say, stripMarks, tr } from '../i18n';

function show(v: number) {
  const a = Math.abs(v);
  const digits = a >= 1000 ? 0 : a >= 10 ? 2 : 4;
  return ltr(v.toLocaleString('en-US', { maximumFractionDigits: digits }).replace(/^-/, '−'));
}

function withUnit(v: number, unit?: string) {
  if (unit === '$') return ltr((v < 0 ? '−$' : '$') + stripMarks(show(Math.abs(v))));
  return unit ? `${show(v)} ${tr(unit)}` : show(v);
}

export function Validation() {
  const cases = useMemo(() => runValidation(), []);
  const all = cases.flatMap((c) => c.checks);
  const passed = all.filter(matches).length;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>{say('Validation')}</h1>
          <p className="muted">{say('Reference cases with known answers, recalculated live by the engine. Tolerance {0}%.', DEFAULT_TOLERANCE * 100)}</p>
        </div>
        <StatusBadge tone={passed === all.length ? 'good' : 'bad'}>
          {say('{0} of {1} checks match', passed, all.length)}</StatusBadge>
      </div>
      <Card>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>{say('Case')}</th>
                <th>{say('Check')}</th>
                <th className="num">{say('Expected')}</th>
                <th className="num">{say('Got')}</th>
                <th>{say('Match')}</th>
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
                            {tr(c.title)}
                            <div className="muted small">{tr(c.area)}</div>
                          </>
                        )}
                      </td>
                      <td>{tr(k.label)}</td>
                      <td className="num">{withUnit(k.expected, k.unit)}</td>
                      <td className="num">{withUnit(k.got, k.unit)}</td>
                      <td>
                        <StatusBadge tone={ok ? 'good' : 'bad'}>{ok ? say('Match') : say('No match')}</StatusBadge>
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
