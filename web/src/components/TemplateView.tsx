import { Alert, Badge, Code, Group, Paper, SimpleGrid, Stack, Table, Text } from '@mantine/core';
import { IconAlertTriangle } from '@tabler/icons-react';
import type { RunResult } from '../lib/run.ts';

/**
 * What the model actually wrote: the answer with {{merge fields}} still in it. The model never
 * saw the rows; the server filled these fields from them. Unresolved fields are listed with why.
 */
export function TemplateView({ result }: { result: RunResult | null }) {
  if (!result) {
    return (
      <Text size="sm" c="dimmed">
        The template shows once the answer is finished.
      </Text>
    );
  }
  const merge = result.merge;
  if (!result.answerTemplate) {
    return (
      <Text size="sm" c="dimmed">
        No database data was used, so the model&apos;s answer had no merge fields. The answer tab shows it as written.
      </Text>
    );
  }
  return (
    <Stack gap="md">
      {merge && (
        <SimpleGrid cols={{ base: 2, sm: 4 }} spacing="sm">
          <Stat label="Merge fields" value={merge.fields} />
          <Stat label="Unresolved" value={merge.unresolved.length} danger={merge.unresolved.length > 0} />
          <Stat label="Calls used" value={merge.usedCalls.length} />
          <Stat label="Empty or cut" value={merge.emptyCalls.length + merge.truncatedCalls.length} />
        </SimpleGrid>
      )}
      {merge && merge.unresolved.length > 0 && (
        <Alert color="red" icon={<IconAlertTriangle size={18} />} title="Fields that couldn't be filled">
          <Table fz="sm" withRowBorders={false} verticalSpacing={2}>
            <Table.Tbody>
              {merge.unresolved.map((u) => (
                <Table.Tr key={`${u.field}:${u.reason}`}>
                  <Table.Td ff="monospace" w="40%">
                    {u.field}
                  </Table.Td>
                  <Table.Td>{u.reason}</Table.Td>
                </Table.Tr>
              ))}
            </Table.Tbody>
          </Table>
        </Alert>
      )}
      {merge && (merge.emptyCalls.length > 0 || merge.truncatedCalls.length > 0) && (
        <Group gap={6}>
          {merge.emptyCalls.map((c) => (
            <Badge key={`e-${c}`} color="gray" variant="light" tt="none" ff="monospace">
              {c}: no rows
            </Badge>
          ))}
          {merge.truncatedCalls.map((c) => (
            <Badge key={`t-${c}`} color="orange" variant="light" tt="none" ff="monospace">
              {c}: cut at row cap
            </Badge>
          ))}
        </Group>
      )}
      <Paper withBorder radius="md" p={0}>
        <Code block fz="sm" style={{ whiteSpace: 'pre-wrap', background: 'transparent' }}>
          {highlightFields(result.answerTemplate)}
        </Code>
      </Paper>
    </Stack>
  );
}

function highlightFields(template: string) {
  return template.split(/(\{\{[^{}]+\}\})/g).map((part, i) =>
    i % 2 === 1 ? (
      // oxlint-disable-next-line no-array-index-key -- positions are the identity of template parts
      <span key={i} className="bqa-field">
        {part}
      </span>
    ) : (
      part
    ),
  );
}

function Stat({ label, value, danger }: { label: string; value: number; danger?: boolean }) {
  return (
    <Paper withBorder radius="md" p="sm">
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text fw={600} fz="lg" c={danger ? 'red' : undefined} className="bqa-num">
        {value}
      </Text>
    </Paper>
  );
}
