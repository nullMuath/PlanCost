import { APP_NAME } from '../config/app';
import { useSvgId } from './charts/useSvgId';

/**
 * The PlanCost mark: a precision architectural drafting compass with a transparent
 * hinge cutout, suspended Blueprint Cobalt plumb-bob, and Warm Brass calibrated forecast arc.
 */
export function Mark({ className = 'mark' }: { className?: string }) {
  const maskId = useSvgId('mark-cut');
  return (
    <svg className={className} width="36" height="36" viewBox="0 0 48 48" fill="none" aria-hidden="true">
      <defs>
        {/* Crisp architectural gap where the brass forecast arc crosses the compass legs */}
        <mask id={maskId}>
          <rect width="48" height="48" fill="#ffffff" />
          <path d="M8 31.8C17.8 33.4 30.2 28.2 38.4 15.2" stroke="#000000" strokeWidth="5.4" strokeLinecap="round" />
        </mask>
      </defs>

      {/* Drafting compass A-frame with true transparent hinge cutout (evenodd) */}
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        mask={`url(#${maskId})`}
        d="M24 4.5L9.5 40.5H14.6L24 17.2L33.4 40.5H38.5L24 4.5ZM24 10.1A2.4 2.4 0 1 0 24 14.9A2.4 2.4 0 1 0 24 10.1Z"
        fill="currentColor"
      />

      {/* Suspended plumb line & faceted Blueprint Cobalt plumb-bob */}
      <g className="mark-plumb">
        <line x1="24" y1="15" x2="24" y2="27.2" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" />
        <circle cx="24" cy="29" r="1.75" stroke="#2563EB" strokeWidth="1.5" />
        <path
          d="M24 31L19.1 35.6L24 43.8L28.9 35.6L24 31Z"
          fill="#2563EB"
          fillOpacity="0.24"
          stroke="#2563EB"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
        <path d="M24 31V43.8M19.1 35.6H28.9" stroke="#60A5FA" strokeWidth="1.15" strokeOpacity="0.9" />
      </g>

      {/* Warm Brass calibrated rising forecast arc + precision tick marks */}
      <path d="M8 31.8C17.8 33.4 30.2 28.2 38.4 15.2" stroke="#C58F36" strokeWidth="2.4" strokeLinecap="round" />
      <path d="M16.8 30.1L17.5 32.9M27.8 25.1L29.4 27.4M34.5 18.8L36.8 20.5" stroke="#E0AA4F" strokeWidth="1.65" strokeLinecap="round" />
    </svg>
  );
}

/** Crisp Swiss architectural wordmark driven by APP_NAME. */
export function Wordmark() {
  return <span className="wordmark">{APP_NAME}</span>;
}
