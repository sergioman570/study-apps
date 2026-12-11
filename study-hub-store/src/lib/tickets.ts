import type { TicketKind, TicketStatus } from '@/lib/api';

export const TICKET_KINDS: { key: TicketKind; label: string; icon: string; tone: string }[] = [
  { key: 'idea', label: 'Idea', icon: 'bulb', tone: 'amber' },
  { key: 'bug', label: 'Bug', icon: 'bug', tone: 'rose' },
  { key: 'question', label: 'Question', icon: 'help-circle', tone: 'blue' },
  { key: 'complaint', label: 'Complaint', icon: 'megaphone', tone: 'pink' },
  { key: 'other', label: 'Other', icon: 'chatbubble-ellipses', tone: 'teal' },
];
export const kindOf = (k: TicketKind) => TICKET_KINDS.find((x) => x.key === k) ?? TICKET_KINDS[4];
export const STATUS_LABEL: Record<TicketStatus, string> = { open: 'Open', in_progress: 'In progress', done: 'Done' };
export const STATUS_TONE: Record<TicketStatus, 'warn' | 'accent' | 'success'> = { open: 'warn', in_progress: 'accent', done: 'success' };
