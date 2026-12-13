export const TOOLS = [
  { id: 'deadline', label: 'Deadline chance (PERT)' },
  { id: 'availability', label: 'Availability' },
  { id: 'capacity', label: 'Server capacity' },
  { id: 'return', label: 'Return on investment' },
  { id: 'llm', label: 'AI feature cost' },
] as const;
export type ToolId = (typeof TOOLS)[number]['id'];
