/** The numbers an assistant may talk about, as plain text. All of them come from the engine. */
import { COCOMO_MODE_LABELS, COST_DRIVERS, IMPOSSIBLE_RATIO, RATING_LABELS, computeProject, fmt, type ProjectInput } from '../engine';
import { headline } from './whatIf';

export function projectFacts(p: ProjectInput): string {
  const e = computeProject(p);
  const t = e.timeline;
  const started = t.status.kind !== 'not-started';
  const usd = (n: number) => `$${fmt(n, 0)}`;
  return [
    `Project: ${p.name} (${p.status})`,
    `Description: ${p.description}`,
    `Type: ${COCOMO_MODE_LABELS[p.mode]}; language: ${p.language}; labour rate: ${usd(p.rate)} per person-month`,
    `Size: ${fmt(e.fp.value.fp, 1)} function points (counts ${Object.entries(p.counts).map(([k, v]) => `${k} ${v}`).join(', ')}; sum of system characteristics ${p.sumFi}), about ${fmt(e.loc.value, 0)} lines of code`,
    `Cost drivers: ${Object.entries(p.drivers).map(([id, r]) => `${COST_DRIVERS.find((d) => d.id === id)?.name ?? id} (${id}) ${RATING_LABELS[r]}`).join('; ')}`,
    `Effort: ${fmt(e.final.value.effort, 1)} person-months, average of five methods (${e.methods.map((m) => `${m.method} ${fmt(m.effort, 1)}${m.include ? '' : ' [not averaged]'}`).join(', ')}); lowest/highest ratio ${fmt(e.final.value.agreement, 2)}`,
    `Nominal duration: ${fmt(e.duration, 1)} months; average team: ${fmt(e.team, 1)} people`,
    `Budget: P50 ${usd(e.simulation.p50)}, P80 ${usd(e.simulation.p80)}; labour budget (BAC) ${usd(e.budget)}`,
    `Client deadline: ${p.deadline} months; feasibility: ${e.feasibility} (anything below ${fmt(e.duration * IMPOSSIBLE_RATIO, 1)} months is Impossible); PERT chance of meeting it: ${fmt(e.deadlineProbability.value.probability * 100, 0)}%`,
    `Biggest cost drivers: ${e.costDrivers.map((d) => `${d.name} ${usd(d.low)} to ${usd(d.high)}`).join('; ')}`,
    started
      ? `Progress: month ${fmt(t.elapsed, 1)}, ${fmt(t.eva.percentComplete * 100, 0)}% complete, spent ${usd(t.eva.ac)}; status: ${t.status.label}; SPI ${fmt(t.eva.spi)}, CPI ${fmt(t.eva.cpi)}; forecast finish: month ${fmt(t.forecastFinish, 1)}; forecast cost at completion ${usd(t.eva.eac)}`
      : 'Progress: not started',
    `Risks (total exposure ${usd(e.riskRegister.total)}): ${e.riskRegister.rows.map((r) => `"${r.name}" probability ${fmt(r.probability * 100, 0)}%, cost ${usd(r.cost)}, exposure ${usd(r.exposure)}`).join('; ') || 'none recorded'}`,
    `Business case: benefit ${usd(p.economics.annualBenefit)} a year, running cost ${usd(p.economics.annualOperating)} a year, ${p.economics.years} years, discount rate ${fmt(p.economics.discountRate * 100, 1)}%; net present value ${usd(headline(e, p).npv)}`,
  ].join('\n');
}
