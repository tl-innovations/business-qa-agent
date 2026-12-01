import { Alert, Badge, Card, Group, Stack, Text } from '@mantine/core';
import { IconAlertTriangle, IconInfoCircle } from '@tabler/icons-react';
import type { DataResult } from '../../../src/events.ts';
import { formatArg, type MergeOptions } from '../lib/format.ts';
import { DataTable } from './DataTable.tsx';

/** One card per database call: what ran, with which arguments, and its rows. */
export function DataResults({
  data,
  format,
  rowsDropped,
}: {
  data: DataResult[];
  format: MergeOptions;
  rowsDropped: boolean;
}) {
  if (data.length === 0) {
    return (
      <Text size="sm" c="dimmed">
        No database tools ran for this question.
      </Text>
    );
  }
  return (
    <Stack gap="md">
      {rowsDropped && (
        <Alert color="gray" icon={<IconInfoCircle size={18} />}>
          The rows for this older run were dropped to make room in this browser&apos;s storage. Ask again to see them.
        </Alert>
      )}
      {data.map((result) => (
        <Card key={result.id} id={`call-${result.id}`} withBorder radius="md" padding="md">
          <Group justify="space-between" align="flex-start" mb="xs" gap="xs">
            <Stack gap={4}>
              <Group gap={6}>
                <Text fw={600} ff="monospace" size="sm">
                  {result.id}
                </Text>
                {result.id !== result.tool && (
                  <Badge size="xs" variant="light" color="gray" tt="none" ff="monospace">
                    {result.tool}
                  </Badge>
                )}
              </Group>
              <Group gap={4}>
                {Object.entries(result.arguments).map(([key, value]) => (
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
            </Stack>
            <Group gap={6}>
              {result.status === 'failed' ? (
                <Badge color="red" variant="light">
                  Failed
                </Badge>
              ) : (
                <Badge color="gray" variant="light" className="bqa-num">
                  {result.rowCount.toLocaleString()} {result.rowCount === 1 ? 'row' : 'rows'}
                </Badge>
              )}
              {result.truncated && (
                <Badge color="orange" variant="light">
                  Cut at row cap
                </Badge>
              )}
            </Group>
          </Group>
          {result.status === 'failed' ? (
            <Alert color="red" icon={<IconAlertTriangle size={16} />} p="xs">
              {result.error}
            </Alert>
          ) : (
            <DataTable fields={result.fields} rows={result.rows} format={format} csvName={result.id} />
          )}
        </Card>
      ))}
    </Stack>
  );
}
