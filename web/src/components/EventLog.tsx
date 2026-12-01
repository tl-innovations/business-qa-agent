import { Accordion, Badge, Button, Code, Group, Text } from '@mantine/core';
import { IconDownload } from '@tabler/icons-react';
import type { AgentEvent } from '../../../src/events.ts';
import { downloadText } from '../lib/download.ts';
import type { RunState } from '../lib/run.ts';

const TYPE_COLORS: Record<string, string> = {
  'run.started': 'blue',
  'run.completed': 'teal',
  'run.failed': 'red',
  'step.started': 'gray',
  'step.completed': 'lagoon',
  'step.skipped': 'gray',
  'step.failed': 'red',
};

/** The raw events, exactly as the server sent them (answer deltas are counted, not listed). */
export function EventLog({ run }: { run: RunState }) {
  const start = Date.parse(run.events.find((e) => e.type === 'run.started')?.at ?? run.createdAt);
  return (
    <>
      <Group justify="space-between" mb="sm">
        <Text size="sm" c="dimmed">
          {run.events.length} events
          {run.deltaCount > 0 ? `, plus ${run.deltaCount.toLocaleString()} answer deltas (not listed)` : ''}.
        </Text>
        <Button
          size="compact-sm"
          variant="default"
          leftSection={<IconDownload size={14} />}
          onClick={() =>
            downloadText(`run-${run.serverRunId ?? run.id}.json`, JSON.stringify(run, null, 2), 'application/json')
          }
        >
          Run JSON
        </Button>
      </Group>
      <Accordion variant="separated" multiple chevronPosition="left">
        {run.events.map((event, i) => (
          // oxlint-disable-next-line no-array-index-key -- events have no id; their order is fixed
          <Accordion.Item key={i} value={String(i)}>
            <Accordion.Control>
              <Group gap="sm" wrap="nowrap">
                <Text size="xs" c="dimmed" w={64} ta="right" className="bqa-num" style={{ flexShrink: 0 }}>
                  {offset(event, start)}
                </Text>
                <Badge size="sm" variant="light" color={TYPE_COLORS[event.type] ?? 'gray'} tt="none" ff="monospace">
                  {event.type}
                </Badge>
                <Text size="sm" truncate="end">
                  {describe(event)}
                </Text>
              </Group>
            </Accordion.Control>
            <Accordion.Panel>
              <Code block fz="xs">
                {JSON.stringify(event, null, 2)}
              </Code>
            </Accordion.Panel>
          </Accordion.Item>
        ))}
      </Accordion>
    </>
  );
}

function offset(event: AgentEvent, start: number): string {
  if (!('at' in event)) return '';
  const ms = Date.parse(event.at) - start;
  return Number.isFinite(ms) ? `+${(ms / 1000).toFixed(2)} s` : '';
}

function describe(event: AgentEvent): string {
  switch (event.type) {
    case 'run.started':
      return event.question;
    case 'step.started':
    case 'step.completed':
      return event.label;
    case 'step.skipped':
      return `${event.key}: ${event.reason}`;
    case 'step.failed':
      return `${event.key}: ${event.error}`;
    case 'run.completed':
      return `${event.answer.length.toLocaleString()} characters, ${event.data.length} data results`;
    case 'run.failed':
      return event.error;
    case 'answer.delta':
      return event.text;
  }
}
