/** Illustrative sample projects. All numbers are made up for demonstration. */
import { DEFAULT_LABOUR_RATE, HOURS_PER_PERSON_MONTH, APP_NAME, SELF_REPO } from '../config/app';
import { functionPoints, type CocomoMode, type FpCounts, type ProjectInput, type ProjectStatus, type Rating, type Risk } from '../engine';
import { mockDelphiPanel } from '../ai/mockProvider';

/**
 * Illustrative default productivity by project type (LOC and FP per person-month).
 * Teams should replace these with their own historical data.
 */
export const DEFAULT_PRODUCTIVITY: Record<CocomoMode, { loc: number; fp: number }> = {
  organic: { loc: 400, fp: 8 },
  semidetached: { loc: 250, fp: 5 },
  embedded: { loc: 130, fp: 1.2 },
};

interface Seed {
  id: string;
  name: string;
  description: string;
  status: ProjectStatus;
  mode: CocomoMode;
  language: string;
  counts: FpCounts;
  sumFi: number;
  deadline: number;
  drivers: Record<string, Rating>;
  risks: Omit<Risk, 'id'>[];
  progress?: { elapsed: number; percentComplete: number; actualCost: number };
  economics: ProjectInput['economics'];
  evidence?: ProjectInput['evidence'];
}

/** Turn a few key facts into a full project input (the Delphi panel comes from the mock AI). */
export function makeProject(s: Seed): ProjectInput {
  const fp = functionPoints({ counts: s.counts, gsc: s.sumFi }).value.fp;
  const prod = DEFAULT_PRODUCTIVITY[s.mode];
  const baseHours = (fp / prod.fp) * HOURS_PER_PERSON_MONTH;
  return {
    id: s.id,
    name: s.name,
    description: s.description,
    status: s.status,
    mode: s.mode,
    language: s.language,
    counts: s.counts,
    sumFi: s.sumFi,
    drivers: s.drivers,
    rate: DEFAULT_LABOUR_RATE,
    deadline: s.deadline,
    locProductivity: prod.loc,
    fpProductivity: prod.fp,
    reusePercent: 10,
    icase: 'N',
    delphiTasks: mockDelphiPanel(s.name, baseHours).tasks,
    risks: s.risks.map((r, i) => ({ ...r, id: `${s.id}-r${i + 1}` })),
    progress: s.progress ?? { elapsed: 0, percentComplete: 0, actualCost: 0 },
    economics: s.economics,
    evidence: s.evidence,
  };
}

export const SELF_PROJECT_ID = 'self-tracking';

/** This app, estimated like any other project and tracked from its own repository. */
const SELF_PROJECT = makeProject({
  id: SELF_PROJECT_ID,
  name: `${APP_NAME} (this repository)`,
  description: 'This app, estimated with itself and tracked from its own GitHub repository.',
  status: 'In review',
  mode: 'organic',
  language: 'OO languages',
  counts: { EI: 10, EO: 12, EQ: 14, ILF: 4, EIF: 2 },
  sumFi: 40,
  deadline: 9,
  drivers: { RELY: 'N', CPLX: 'N', ACAP: 'N', PCAP: 'N', TOOL: 'H' },
  risks: [
    { name: 'GitHub rate limits slow down syncing', probability: 0.3, cost: 4000 },
    { name: 'Real AI provider costs more than planned', probability: 0.25, cost: 8000 },
  ],
  evidence: { EI: 'Create and edit estimates, connect a repository, sync', EO: 'Charts, timeline, formula panels, explanations', EQ: 'Projects list, validation cases, tools', ILF: 'Projects, tracking settings, synced repository data', EIF: 'GitHub API, AI provider' },
  economics: { annualBenefit: 60000, annualOperating: 6000, years: 3, discountRate: 0.1 },
});

export const SAMPLE_PROJECTS: ProjectInput[] = [
  ...(SELF_REPO ? [SELF_PROJECT] : []),
  makeProject({
    id: 'ticketing-portal',
    name: 'Event Ticketing Portal',
    description: 'Visitors browse events, book seats and pay for tickets online.',
    status: 'In review',
    mode: 'organic',
    language: 'Java',
    counts: { EI: 24, EO: 14, EQ: 18, ILF: 9, EIF: 3 },
    sumFi: 45,
    deadline: 3,
    drivers: { RELY: 'H', CPLX: 'N', ACAP: 'H', PCAP: 'N', TOOL: 'H' },
    risks: [
      { name: 'Requirements change during the peak booking season', probability: 0.6, cost: 40000 },
      { name: 'Legacy venue system integration is harder than expected', probability: 0.4, cost: 25000 },
      { name: 'Key developer leaves', probability: 0.2, cost: 30000 },
    ],
    progress: { elapsed: 1.5, percentComplete: 0.1, actualCost: 70000 },
    evidence: { EI: 'Book, change and cancel tickets; pay; update profile', EO: 'E-ticket PDF, payment receipt, confirmation emails', EQ: 'Search events, view seat map, view my bookings', ILF: 'Customers, events, venues, seats, bookings, payments', EIF: 'Legacy venue system, payment gateway, identity provider' },
    economics: { annualBenefit: 260000, annualOperating: 40000, years: 5, discountRate: 0.1 },
  }),
  makeProject({
    id: 'clinic-appointments',
    name: 'Clinic Appointment App',
    description: 'Patients book, change and cancel appointments; staff manage schedules.',
    status: 'Final',
    mode: 'organic',
    language: 'Java',
    counts: { EI: 12, EO: 8, EQ: 10, ILF: 6, EIF: 2 },
    sumFi: 38,
    deadline: 10,
    drivers: { RELY: 'H', CPLX: 'L', ACAP: 'N', PCAP: 'H', TOOL: 'H' },
    risks: [
      { name: 'Patient data privacy review delays launch', probability: 0.3, cost: 20000 },
      { name: 'SMS reminder provider changes pricing', probability: 0.25, cost: 8000 },
    ],
    progress: { elapsed: 6, percentComplete: 0.78, actualCost: 150000 },
    evidence: { EI: 'Book, change and cancel appointments; staff edit schedules', EO: 'SMS and email reminders, daily schedule sheet', EQ: 'Find a free slot, view my appointments', ILF: 'Patients, doctors, schedules, appointments', EIF: 'SMS provider, clinic HR system' },
    economics: { annualBenefit: 120000, annualOperating: 15000, years: 5, discountRate: 0.1 },
  }),
  makeProject({
    id: 'marketplace',
    name: 'E-commerce Marketplace',
    description: 'Many sellers list products; buyers search, order and pay through a gateway.',
    status: 'Draft',
    mode: 'semidetached',
    language: 'Java',
    counts: { EI: 30, EO: 22, EQ: 25, ILF: 14, EIF: 6 },
    sumFi: 50,
    deadline: 12,
    drivers: { RELY: 'H', CPLX: 'H', ACAP: 'N', PCAP: 'N', TOOL: 'N' },
    risks: [
      { name: 'Payment gateway certification takes longer', probability: 0.5, cost: 60000 },
      { name: 'Peak-season load needs extra infrastructure work', probability: 0.35, cost: 45000 },
      { name: 'Seller onboarding rules change', probability: 0.4, cost: 30000 },
    ],
    evidence: { EI: 'List products, place orders, write reviews, manage stock', EO: 'Invoices, seller payouts report, order emails', EQ: 'Product search and filters, order tracking', ILF: 'Products, sellers, buyers, orders, reviews, carts', EIF: 'Payment gateway, shipping carriers, tax service' },
    economics: { annualBenefit: 900000, annualOperating: 150000, years: 5, discountRate: 0.12 },
  }),
  makeProject({
    id: 'drone-controller',
    name: 'Drone Flight Controller',
    description: 'Real-time control software for a delivery drone, with sensor fusion and fail-safes.',
    status: 'In review',
    mode: 'embedded',
    language: 'C',
    counts: { EI: 14, EO: 10, EQ: 8, ILF: 12, EIF: 5 },
    sumFi: 55,
    deadline: 18,
    drivers: { RELY: 'VH', CPLX: 'VH', ACAP: 'H', PCAP: 'H', TOOL: 'N' },
    risks: [
      { name: 'Aviation safety certification finds issues', probability: 0.45, cost: 180000 },
      { name: 'Sensor hardware revision', probability: 0.3, cost: 90000 },
      { name: 'Real-time deadlines missed on target CPU', probability: 0.25, cost: 120000 },
    ],
    progress: { elapsed: 5, percentComplete: 0.28, actualCost: 560000 },
    evidence: { EI: 'Pilot commands, mission upload, configuration changes', EO: 'Telemetry stream, flight logs, alarms', EQ: 'Status queries, health checks', ILF: 'Mission plan, sensor calibration, flight log, geofence map', EIF: 'GPS, IMU and barometer feeds, ground-station protocol' },
    economics: { annualBenefit: 1400000, annualOperating: 200000, years: 5, discountRate: 0.12 },
  }),
  makeProject({
    id: 'library-system',
    name: 'Library Management System',
    description: 'Members search, reserve and borrow books; librarians manage the catalogue, loans and fines.',
    status: 'Draft',
    mode: 'organic',
    language: 'Java',
    counts: { EI: 11, EO: 5, EQ: 4, ILF: 6, EIF: 2 },
    sumFi: 44,
    deadline: 6,
    drivers: { RELY: 'H', CPLX: 'N', ACAP: 'N', PCAP: 'N', TOOL: 'H' },
    risks: [
      { name: 'Payment gateway integration takes longer than planned', probability: 0.35, cost: 15000 },
      { name: 'Publisher catalogue API changes its format', probability: 0.3, cost: 8000 },
      { name: 'Library staff ask for new reports after testing', probability: 0.5, cost: 10000 },
    ],
    evidence: {
      EI: 'Add, edit and delete books; register and update profile; check out and check in; reserve and cancel; pay a fine; import publisher data',
      EO: 'Book-available and overdue emails, fine calculation, monthly report, statistics export',
      EQ: 'Search the catalogue, view availability, view current loans, view loan history',
      ILF: 'Books, members, loans, reservations, fines, audit log',
      EIF: 'Payment gateway, publisher catalogue API',
    },
    economics: { annualBenefit: 90000, annualOperating: 12000, years: 5, discountRate: 0.1 },
  }),
];
