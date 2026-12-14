import { mark } from '../i18n';

export const TOOLS = [
  { id: 'deadline', label: mark('Deadline chance (PERT)') },
  { id: 'availability', label: mark('Availability') },
  { id: 'capacity', label: mark('Server capacity') },
  { id: 'return', label: mark('Return on investment') },
  { id: 'llm', label: mark('AI feature cost') },
] as const;
export type ToolId = (typeof TOOLS)[number]['id'];
