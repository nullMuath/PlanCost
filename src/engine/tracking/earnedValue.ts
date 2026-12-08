import { fmt, requireNonNegative, requirePositive, step, traced, type Traced } from '../formulaTrace';

export interface EvmInput {
  /** Budget at completion. */
  bac: number;
  /** Planned value (budgeted cost of work scheduled). */
  pv: number;
  /** Earned value (budgeted cost of work performed). */
  ev: number;
  /** Actual cost of work performed. */
  ac: number;
}

export interface EvmResult {
  sv: number;
  spi: number;
  cv: number;
  cpi: number;
  csi: number;
  eac: number;
  percentScheduled: number;
  percentComplete: number;
}

const safeDiv = (a: number, b: number) => (b === 0 ? (a === 0 ? NaN : Infinity) : a / b);

/** Earned value: SV, SPI, CV, CPI, CSI, EAC = BAC / CPI. */
export function earnedValue({ bac, pv, ev, ac }: EvmInput): Traced<EvmResult> {
  requirePositive('BAC', bac);
  requireNonNegative('PV', pv);
  requireNonNegative('EV', ev);
  requireNonNegative('AC', ac);
  const sv = ev - pv;
  const spi = safeDiv(ev, pv);
  const cv = ev - ac;
  const cpi = safeDiv(ev, ac);
  const csi = cpi * spi;
  const eac = Number.isFinite(cpi) && cpi > 0 ? bac / cpi : bac;
  return traced(
    { sv, spi, cv, cpi, csi, eac, percentScheduled: pv / bac, percentComplete: ev / bac },
    [
      step('Schedule variance', 'SV = EV − PV', `${fmt(ev, 0)} − ${fmt(pv, 0)}`, sv, '$'),
      step('Schedule index', 'SPI = EV / PV', `${fmt(ev, 0)} / ${fmt(pv, 0)}`, spi),
      step('Cost variance', 'CV = EV − AC', `${fmt(ev, 0)} − ${fmt(ac, 0)}`, cv, '$'),
      step('Cost index', 'CPI = EV / AC', `${fmt(ev, 0)} / ${fmt(ac, 0)}`, cpi),
      step('Cost-schedule index', 'CSI = CPI × SPI', `${fmt(cpi, 3)} × ${fmt(spi, 3)}`, csi),
      step('Cost at completion', 'EAC = BAC / CPI', `${fmt(bac, 0)} / ${fmt(cpi, 3)}`, eac, '$'),
    ],
  );
}

export interface ProgressInput {
  bac: number;
  plannedDuration: number;
  elapsed: number;
  /** 0–1 */
  percentComplete: number;
  actualCost: number;
}

export interface ProgressResult extends EvmResult {
  pv: number;
  ev: number;
  ac: number;
  forecastFinish: number;
  monthsBehind: number;
}

/**
 * Earned value from progress. Linear plan: PV = BAC × min(1, elapsed / T_plan).
 * Forecast finish = T_plan / SPI. Months behind = elapsed − %complete × T_plan.
 */
export function progressEarnedValue({
  bac,
  plannedDuration,
  elapsed,
  percentComplete,
  actualCost,
}: ProgressInput): Traced<ProgressResult> {
  requirePositive('Planned duration', plannedDuration);
  requireNonNegative('Elapsed', elapsed);
  if (!(percentComplete >= 0 && percentComplete <= 1)) throw new RangeError('% complete must be 0–100%');
  const pv = bac * Math.min(1, elapsed / plannedDuration);
  const ev = bac * percentComplete;
  const ac = actualCost;
  const base = earnedValue({ bac, pv, ev, ac });
  const spi = base.value.spi;
  const forecastFinish = Number.isFinite(spi) && spi > 0 ? plannedDuration / spi : percentComplete >= 1 ? elapsed : plannedDuration;
  const monthsBehind = elapsed - percentComplete * plannedDuration;
  return traced({ ...base.value, pv, ev, ac, forecastFinish, monthsBehind }, [
    step('Planned value', 'PV = BAC × min(1, elapsed / T_plan)', `${fmt(bac, 0)} × min(1, ${fmt(elapsed, 1)} / ${fmt(plannedDuration, 1)})`, pv, '$'),
    step('Earned value', 'EV = BAC × %complete', `${fmt(bac, 0)} × ${fmt(percentComplete, 2)}`, ev, '$'),
    ...base.steps,
    step('Forecast finish', 'T_forecast = T_plan / SPI', `${fmt(plannedDuration, 1)} / ${fmt(spi, 3)}`, forecastFinish, 'months'),
    step('Months behind', 'Δ = elapsed − %complete × T_plan', `${fmt(elapsed, 1)} − ${fmt(percentComplete, 2)} × ${fmt(plannedDuration, 1)}`, monthsBehind, 'months'),
  ]);
}
