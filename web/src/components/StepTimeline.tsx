import {
  Anchor,
  Badge,
  Code,
  Collapse,
  Group,
  Loader,
  Progress,
  Stack,
  Table,
  Text,
  Timeline,
  Tooltip,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import { IconCheck, IconPlayerSkipForward, IconX } from '@tabler/icons-react';
import type { ReactNode } from 'react';
import type { StepState, StepStatus } from '../lib/run.ts';
import { formatArg, formatDuration, formatPercent } from '../lib/format.ts';

const STATUS_COLOR: Record<StepStatus, string> = {
  running: 'blue',
  completed: 'teal',
  skipped: 'gray',
  failed: 'red',
};

function Bullet({ status }: { status: StepStatus }) {
  if (status === 'running') return <Loader size={12} color="white" />;
  if (status === 'completed') return <IconCheck size={13} stroke={2.6} />;
  if (status === 'skipped') return <IconPlayerSkipForward size={12} />;
  return <IconX size={13} stroke={2.6} />;
}

/** Every step the agent took, in the order it started, with what each one decided. */
export function StepTimeline({ steps, waiting }: { steps: StepState[]; waiting: boolean }) {
  if (steps.length === 0) {
    return (
      <Group gap="xs">
        {waiting && <Loader size="xs" />}
        <Text size="sm" c="dimmed">
          {waiting ? 'Connecting to the agent…' : 'No steps were recorded.'}
        </Text>
      </Group>
    );
  }
  return (
    <Timeline bulletSize={22} lineWidth={2} active={steps.length - 1}>
      {steps.map((step) => (
        <Timeline.Item
          key={step.key}
          color={STATUS_COLOR[step.status]}
          bullet={<Bullet status={step.status} />}
          title={
            <Group justify="space-between" gap="xs" wrap="nowrap">
              <Text size="sm" fw={600} c={step.status === 'skipped' ? 'dimmed' : undefined}>
                {step.label}
              </Text>
              {step.durationMs !== null && (
                <Text size="xs" c="dimmed" className="bqa-num" style={{ whiteSpace: 'nowrap' }}>
                  {formatDuration(step.durationMs)}
                </Text>
              )}
            </Group>
          }
        >
          <StepDetails step={step} />
        </Timeline.Item>
      ))}
    </Timeline>
  );
}

function StepDetails({ step }: { step: StepState }) {
  if (step.status === 'skipped') return <Note>{step.reason}</Note>;
  if (step.status === 'failed') {
    return (
      <Text size="xs" c="red" mt={2}>
        {step.error}
      </Text>
    );
  }
  if (step.status === 'running' || !step.data) return null;
  const data = step.data;
  switch (step.step) {
    case 'route':
      return <RouteDetails data={data} />;
    case 'select_tools':
      return <SelectDetails data={data} />;
    case 'plan_tool_calls':
      return <PlanDetails data={data} />;
    case 'run_tool':
      return <RunToolDetails data={data} />;
    case 'search_documents':
      return <SearchDetails data={data} />;
    case 'write_answer':
      return <WriteDetails data={data} />;
  }
}

interface RouteData {
  purpose?: string;
  purposeConfidence?: number;
  useDatabase?: boolean;
  useDocuments?: boolean;
  clarify?: boolean;
  unavailable?: string[];
  probabilities?: { needsDatabase?: number; needsDocuments?: number; isAmbiguous?: number };
}

const PURPOSE_LABELS: Record<string, string> = {
  business_data: 'Business data',
  business_documents: 'Business documents',
  data_and_documents: 'Data and documents',
  general: 'General question',
  unclear: 'Unclear',
  other: 'Other',
};

function RouteDetails({ data }: { data: RouteData }) {
  const p = data.probabilities ?? {};
  return (
    <Stack gap={6} mt={4}>
      <Text size="xs">
        Purpose: <b>{PURPOSE_LABELS[data.purpose ?? ''] ?? data.purpose}</b>{' '}
        <Text span c="dimmed" size="xs">
          ({formatPercent(data.purposeConfidence)} sure)
        </Text>
      </Text>
      <Probability label="Needs the database" value={p.needsDatabase} />
      <Probability label="Needs documents" value={p.needsDocuments} />
      <Probability label="Ambiguous" value={p.isAmbiguous} color="orange" />
      <Group gap={4}>
        {data.useDatabase && <Flag>database</Flag>}
        {data.useDocuments && <Flag>documents</Flag>}
        {data.clarify && <Flag color="orange">asks to clarify</Flag>}
        {(data.unavailable ?? []).map((u) => (
          <Flag key={u} color="red">
            {u} not configured
          </Flag>
        ))}
      </Group>
    </Stack>
  );
}

interface SelectData {
  considered?: number;
  selected?: Array<{ tool: string; probability: number }>;
}

function SelectDetails({ data }: { data: SelectData }) {
  const selected = data.selected ?? [];
  return (
    <Stack gap={6} mt={4}>
      <Note>
        {selected.length === 0
          ? `None of the ${data.considered ?? 0} tools fit the question.`
          : `Shortlisted ${selected.length} of ${data.considered ?? 0} tools.`}
      </Note>
      {selected.map((s) => (
        <Probability key={s.tool} label={s.tool} value={s.probability} mono />
      ))}
    </Stack>
  );
}

interface PlanData {
  attempts?: number;
  calls?: Array<{ id: string; tool: string; arguments: Record<string, unknown> }>;
  dropped?: number;
}

function PlanDetails({ data }: { data: PlanData }) {
  const calls = data.calls ?? [];
  return (
    <Stack gap={6} mt={4}>
      {calls.length === 0 && <Note>The model didn&apos;t call any tool.</Note>}
      {calls.map((call) => (
        <div key={call.id}>
          <Text size="xs" ff="monospace" fw={600}>
            {call.id}
            {call.id !== call.tool && (
              <Text span c="dimmed" size="xs" ff="monospace">
                {' '}
                → {call.tool}
              </Text>
            )}
          </Text>
          <Arguments args={call.arguments} />
        </div>
      ))}
      {(data.attempts ?? 1) > 1 && <Note>Took {data.attempts} attempts.</Note>}
      {(data.dropped ?? 0) > 0 && <Note>{data.dropped} extra calls dropped (MAX_TOOL_CALLS).</Note>}
    </Stack>
  );
}

interface RunToolData {
  id?: string;
  tool?: string;
  arguments?: Record<string, unknown>;
  rowCount?: number;
  truncated?: boolean;
  sql?: string;
  params?: Array<{ name: string; value: unknown }>;
}

function RunToolDetails({ data }: { data: RunToolData }) {
  return (
    <Stack gap={6} mt={4}>
      <Group gap={6}>
        <Badge size="xs" variant="light" color="gray" ff="monospace" tt="none">
          {data.tool}
        </Badge>
        <Text size="xs">
          <b className="bqa-num">{(data.rowCount ?? 0).toLocaleString()}</b> {data.rowCount === 1 ? 'row' : 'rows'}
        </Text>
        {data.truncated && <Flag color="orange">cut at row cap</Flag>}
      </Group>
      {data.arguments && <Arguments args={data.arguments} />}
      {data.sql && <SqlDetails sql={data.sql} params={data.params ?? []} />}
    </Stack>
  );
}

function SqlDetails({ sql, params }: { sql: string; params: Array<{ name: string; value: unknown }> }) {
  const [opened, { toggle }] = useDisclosure(false);
  return (
    <div>
      <Anchor component="button" type="button" size="xs" onClick={toggle} aria-expanded={opened}>
        {opened ? 'Hide SQL' : 'Show SQL'}
      </Anchor>
      <Collapse expanded={opened}>
        <Code block fz={11} mt={4} style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
          {sql}
        </Code>
        {params.length > 0 && (
          <Table fz="xs" mt={4} withRowBorders={false} verticalSpacing={1}>
            <Table.Tbody>
              {params.map((p) => (
                <Table.Tr key={p.name}>
                  <Table.Td ff="monospace" c="dimmed" w="1%" style={{ whiteSpace: 'nowrap' }}>
                    :{p.name}
                  </Table.Td>
                  <Table.Td ff="monospace">{formatArg(p.value)}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        )}
      </Collapse>
    </div>
  );
}

interface SearchData {
  count?: number;
  topScore?: number | null;
  sources?: string[];
}

function SearchDetails({ data }: { data: SearchData }) {
  return (
    <Stack gap={4} mt={4}>
      <Note>
        {data.count ?? 0} passages
        {data.topScore !== null && data.topScore !== undefined ? `, best match ${data.topScore}` : ''}.
      </Note>
      {(data.sources ?? []).map((s) => (
        <Text key={s} size="xs" ff="monospace" truncate="end">
          {s}
        </Text>
      ))}
    </Stack>
  );
}

interface WriteData {
  mode?: string;
  characters?: number;
  mergeFields?: number;
  unresolved?: number;
}

const MODE_LABELS: Record<string, string> = {
  grounded: 'grounded in sources',
  general: 'general knowledge',
  clarify: 'follow-up question',
};

function WriteDetails({ data }: { data: WriteData }) {
  return (
    <Group gap={4} mt={4}>
      <Flag>{MODE_LABELS[data.mode ?? ''] ?? data.mode}</Flag>
      <Flag color="gray">{(data.characters ?? 0).toLocaleString()} chars</Flag>
      {(data.mergeFields ?? 0) > 0 && <Flag color="gray">{data.mergeFields} merge fields</Flag>}
      {(data.unresolved ?? 0) > 0 && <Flag color="red">{data.unresolved} unresolved</Flag>}
    </Group>
  );
}

function Arguments({ args }: { args: Record<string, unknown> }) {
  const entries = Object.entries(args);
  if (entries.length === 0) return <Note>No parameters.</Note>;
  return (
    <Group gap={4} mt={2}>
      {entries.map(([key, value]) => (
        <Badge
          key={key}
          size="xs"
          variant="outline"
          color={value === null ? 'gray' : 'lagoon'}
          tt="none"
          ff="monospace"
          fw={400}
        >
          {key}: {formatArg(value)}
        </Badge>
      ))}
    </Group>
  );
}

function Probability({
  label,
  value,
  color,
  mono,
}: {
  label: string;
  value: number | undefined;
  color?: string;
  mono?: boolean;
}) {
  return (
    <Tooltip label={`${label}: ${formatPercent(value)}`} openDelay={300}>
      <div>
        <Group justify="space-between" gap="xs" wrap="nowrap">
          <Text size="xs" ff={mono ? 'monospace' : undefined} truncate="end">
            {label}
          </Text>
          <Text size="xs" c="dimmed" className="bqa-num">
            {formatPercent(value)}
          </Text>
        </Group>
        <Progress value={(value ?? 0) * 100} size={4} color={color} mt={2} />
      </div>
    </Tooltip>
  );
}

function Flag({ children, color = 'lagoon' }: { children: ReactNode; color?: string }) {
  return (
    <Badge size="xs" variant="light" color={color} tt="none" fw={500}>
      {children}
    </Badge>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <Text size="xs" c="dimmed" mt={2}>
      {children}
    </Text>
  );
}
