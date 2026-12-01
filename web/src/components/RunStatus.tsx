import { Badge, Box, Loader, Tooltip } from '@mantine/core';
import type { RunStatus } from '../lib/run.ts';

const COLORS: Record<RunStatus, string> = {
  connecting: 'blue',
  running: 'blue',
  completed: 'teal',
  failed: 'red',
  canceled: 'gray',
};

const LABELS: Record<RunStatus, string> = {
  connecting: 'Connecting',
  running: 'Working',
  completed: 'Answered',
  failed: 'Failed',
  canceled: 'Canceled',
};

export function RunStatusBadge({ status }: { status: RunStatus }) {
  const active = status === 'connecting' || status === 'running';
  return (
    <Badge
      color={COLORS[status]}
      variant="light"
      leftSection={active ? <Loader size={10} color={COLORS[status]} /> : undefined}
    >
      {LABELS[status]}
    </Badge>
  );
}

export function RunStatusDot({ status }: { status: RunStatus }) {
  if (status === 'connecting' || status === 'running') return <Loader size={10} />;
  return (
    <Tooltip label={LABELS[status]} openDelay={400}>
      <Box w={8} h={8} style={{ borderRadius: 8, background: `var(--mantine-color-${COLORS[status]}-6)` }} />
    </Tooltip>
  );
}
