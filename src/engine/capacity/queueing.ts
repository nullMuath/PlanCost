import { fmt, requireNonNegative, requirePositive, step, traced, type Traced } from '../formulaTrace';

/** Utilization law: U = X × S. */
export function utilization(throughput: number, serviceTime: number): Traced<number> {
  requireNonNegative('Throughput', throughput);
  requirePositive('Service time', serviceTime);
  const u = throughput * serviceTime;
  return traced(u, [step('Utilization', 'U = X × S', `${fmt(throughput)} × ${fmt(serviceTime, 3)}`, u)]);
}

/** Little's Law: L = λ × R. */
export function littlesLaw(arrivalRate: number, responseTime: number): Traced<number> {
  requireNonNegative('Arrival rate', arrivalRate);
  requireNonNegative('Response time', responseTime);
  const l = arrivalRate * responseTime;
  return traced(l, [step('Requests in system', 'L = λ × R', `${fmt(arrivalRate)} × ${fmt(responseTime, 3)}`, l)]);
}

export interface Mm1Result {
  rho: number;
  responseTime: number;
  stable: boolean;
}

/**
 * M/M/1 response time R = S / (1 − ρ), ρ = λS / c.
 * For c > 1 this is the simple per-server approximation (load split evenly).
 */
export function mm1(arrivalRate: number, serviceTime: number, servers = 1): Traced<Mm1Result> {
  requireNonNegative('Arrival rate', arrivalRate);
  requirePositive('Service time', serviceTime);
  if (!(Number.isInteger(servers) && servers >= 1)) throw new RangeError('Servers must be ≥ 1');
  const rho = (arrivalRate * serviceTime) / servers;
  const stable = rho < 1;
  const responseTime = stable ? serviceTime / (1 - rho) : Infinity;
  return traced({ rho, responseTime, stable }, [
    step('Utilization', 'ρ = λS / c', `${fmt(arrivalRate)} × ${fmt(serviceTime, 3)} / ${servers}`, rho),
    step('Response time', 'R = S / (1 − ρ)', `${fmt(serviceTime, 3)} / (1 − ${fmt(rho, 3)})`, responseTime, 's'),
  ]);
}

/** Servers needed for a target utilization: c = ceil(λS / ρ_target). */
export function serversNeeded(arrivalRate: number, serviceTime: number, targetUtilization: number): Traced<number> {
  requireNonNegative('Arrival rate', arrivalRate);
  requirePositive('Service time', serviceTime);
  if (!(targetUtilization > 0 && targetUtilization < 1)) throw new RangeError('Target utilization must be between 0 and 1');
  const raw = (arrivalRate * serviceTime) / targetUtilization;
  const c = Math.max(1, Math.ceil(raw - 1e-9));
  return traced(c, [
    step('Servers', 'c = ceil(λS / ρ_target)', `ceil(${fmt(arrivalRate)} × ${fmt(serviceTime, 3)} / ${fmt(targetUtilization)})`, c),
  ]);
}

/** Points of the response-time vs utilization "hockey stick" curve for one server. */
export function responseCurve(serviceTime: number, maxRho = 0.97, n = 60): { rho: number; r: number }[] {
  const pts: { rho: number; r: number }[] = [];
  for (let i = 0; i < n; i++) {
    const rho = (maxRho * i) / (n - 1);
    pts.push({ rho, r: serviceTime / (1 - rho) });
  }
  return pts;
}
