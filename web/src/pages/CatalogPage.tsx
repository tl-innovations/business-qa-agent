import {
  Accordion,
  ActionIcon,
  Alert,
  Badge,
  Button,
  Code,
  Container,
  Group,
  Paper,
  Skeleton,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
} from '@mantine/core';
import { IconAlertTriangle, IconFileText, IconKey, IconPencil, IconSearch, IconSend2 } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { useMemo, useState } from 'react';
import { catalogQuery, isUnauthorized, type CatalogTool } from '../api/client.ts';
import { formatArg } from '../lib/format.ts';
import { startRun } from '../state/runs.ts';
import { openSettings, useSettings } from '../state/settings.ts';

export function CatalogPage() {
  const { tool: openTool } = useSearch({ from: '/catalog' });
  const { token } = useSettings();
  const catalog = useQuery(catalogQuery(token));
  const [filter, setFilter] = useState('');

  const tools = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const all = catalog.data?.tools ?? [];
    if (!needle) return all;
    return all.filter((t) =>
      [t.name, t.description, t.resultDescription ?? '', ...t.questions, ...t.output.map((o) => o.label ?? o.name)]
        .join(' ')
        .toLowerCase()
        .includes(needle),
    );
  }, [catalog.data, filter]);

  return (
    <Container size="lg" px={0}>
      <Stack gap="lg">
        <Stack gap={4}>
          <Title order={2} fw={600}>
            Tool catalog
          </Title>
          <Text c="dimmed" maw={680}>
            The reports the agent can run. It picks tools by their descriptions, fills in the parameters from your
            question, and merges the rows into its answer. The model never sees the rows.
          </Text>
        </Stack>

        {isUnauthorized(catalog.error) ? (
          <Alert color="yellow" icon={<IconKey size={18} />} title="This server needs an API token">
            <Group justify="space-between" gap="sm">
              <Text size="sm">Add the server&apos;s API_TOKEN to see its tools.</Text>
              <Button size="xs" variant="white" color="dark" onClick={() => openSettings()}>
                Add token
              </Button>
            </Group>
          </Alert>
        ) : catalog.isError ? (
          <Alert color="red" icon={<IconAlertTriangle size={18} />} title="Couldn't load the tools">
            {catalog.error.message}
          </Alert>
        ) : catalog.isPending ? (
          <Stack gap="sm">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} height={64} radius="md" />
            ))}
          </Stack>
        ) : (
          <>
            <Paper withBorder radius="md" p="md">
              <Group gap="lg" wrap="wrap">
                <Fact label="Tools" value={String(catalog.data.tools.length)} />
                <Fact
                  label="Sources"
                  value={[...new Set(catalog.data.tools.map((t) => `${t.source} (${t.engine})`))].join(', ') || '—'}
                />
                <Fact label="Locale" value={catalog.data.format.locale} />
                <Fact label="Currency" value={catalog.data.format.currency} />
                <Fact label="Time zone" value={catalog.data.format.timeZone} />
                <Fact label="SQL in steps" value={catalog.data.showSql ? 'shown' : 'hidden'} />
              </Group>
              <Group gap="xs" mt="sm" wrap="nowrap" align="flex-start">
                <IconFileText size={16} style={{ marginTop: 2, flexShrink: 0 }} />
                <Text size="sm" c={catalog.data.documents.enabled ? undefined : 'dimmed'}>
                  {catalog.data.documents.enabled
                    ? `Document search is on: ${catalog.data.documents.description}.`
                    : 'Document search is not configured on this server.'}
                </Text>
              </Group>
            </Paper>

            <TextInput
              placeholder="Search tools, columns and sample questions"
              leftSection={<IconSearch size={16} />}
              value={filter}
              onChange={(e) => setFilter(e.currentTarget.value)}
              aria-label="Search tools"
              maw={420}
            />

            {catalog.data.tools.length === 0 ? (
              <Text c="dimmed">No database tools are configured (TOOLS_PATH).</Text>
            ) : tools.length === 0 ? (
              <Text c="dimmed">No tool matches “{filter}”.</Text>
            ) : (
              <Accordion variant="separated" multiple defaultValue={openTool ? [openTool] : []} chevronPosition="left">
                {tools.map((tool) => (
                  <ToolItem key={tool.name} tool={tool} />
                ))}
              </Accordion>
            )}
          </>
        )}
      </Stack>
    </Container>
  );
}

function ToolItem({ tool }: { tool: CatalogTool }) {
  const navigate = useNavigate();
  const ask = (question: string) => {
    const id = startRun(question);
    void navigate({ to: '/run/$runId', params: { runId: id }, search: {} });
  };

  return (
    <Accordion.Item value={tool.name}>
      <Accordion.Control>
        <Stack gap={2}>
          <Group gap="xs">
            <Text fw={600} ff="monospace" size="sm">
              {tool.name}
            </Text>
            <Badge size="xs" variant="light" color="gray">
              {tool.parameters.length} params
            </Badge>
            <Badge size="xs" variant="light" color="gray">
              {tool.output.length} columns
            </Badge>
          </Group>
          <Text size="sm" c="dimmed" lineClamp={1}>
            {tool.description}
          </Text>
        </Stack>
      </Accordion.Control>
      <Accordion.Panel>
        <Stack gap="md">
          <Text size="sm">{tool.description}</Text>
          {tool.resultDescription && (
            <Text size="sm" c="dimmed">
              Rows: {tool.resultDescription}
              {tool.maxRows ? ` At most ${tool.maxRows.toLocaleString()} rows.` : ''}
            </Text>
          )}

          {tool.questions.length > 0 && (
            <Stack gap={6}>
              <SectionLabel>Sample questions</SectionLabel>
              {tool.questions.map((q) => (
                <Group key={q} gap="xs" wrap="nowrap">
                  <Text size="sm" style={{ flex: 1 }}>
                    {q}
                  </Text>
                  <Tooltip label="Edit first">
                    <ActionIcon
                      variant="subtle"
                      color="gray"
                      onClick={() => void navigate({ to: '/', search: { q } })}
                      aria-label="Edit this question first"
                    >
                      <IconPencil size={15} />
                    </ActionIcon>
                  </Tooltip>
                  <Button
                    size="compact-xs"
                    variant="light"
                    rightSection={<IconSend2 size={13} />}
                    onClick={() => ask(q)}
                  >
                    Ask
                  </Button>
                </Group>
              ))}
            </Stack>
          )}

          <Stack gap={6}>
            <SectionLabel>Parameters</SectionLabel>
            {tool.parameters.length === 0 ? (
              <Text size="sm" c="dimmed">
                None.
              </Text>
            ) : (
              <Table.ScrollContainer minWidth={560} type="native">
                <Table fz="sm" verticalSpacing={4} withTableBorder>
                  <Table.Thead>
                    <Table.Tr>
                      <Table.Th>Name</Table.Th>
                      <Table.Th>Type</Table.Th>
                      <Table.Th>Allowed</Table.Th>
                      <Table.Th>Description</Table.Th>
                    </Table.Tr>
                  </Table.Thead>
                  <Table.Tbody>
                    {tool.parameters.map((p) => (
                      <Table.Tr key={p.name}>
                        <Table.Td ff="monospace" style={{ whiteSpace: 'nowrap' }}>
                          {p.name}
                          {p.required === false && (
                            <Text span c="dimmed" size="xs">
                              {' '}
                              optional
                            </Text>
                          )}
                        </Table.Td>
                        <Table.Td ff="monospace">{p.type}</Table.Td>
                        <Table.Td>
                          <Text size="xs">{describeAllowed(p)}</Text>
                        </Table.Td>
                        <Table.Td>{p.description}</Table.Td>
                      </Table.Tr>
                    ))}
                  </Table.Tbody>
                </Table>
              </Table.ScrollContainer>
            )}
          </Stack>

          <Stack gap={6}>
            <SectionLabel>Columns</SectionLabel>
            <Table.ScrollContainer minWidth={520} type="native">
              <Table fz="sm" verticalSpacing={4} withTableBorder>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Column</Table.Th>
                    <Table.Th>Format</Table.Th>
                    <Table.Th>Description</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {tool.output.map((o) => (
                    <Table.Tr key={o.name}>
                      <Table.Td style={{ whiteSpace: 'nowrap' }}>
                        <Text size="sm" ff="monospace">
                          {o.name}
                        </Text>
                        {o.label && o.label !== o.name && (
                          <Text size="xs" c="dimmed">
                            {o.label}
                          </Text>
                        )}
                      </Table.Td>
                      <Table.Td ff="monospace">{o.format ?? 'text'}</Table.Td>
                      <Table.Td>{o.description}</Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Table.ScrollContainer>
            <Text size="xs" c="dimmed">
              In an answer these are merge fields like{' '}
              <Code fz="xs">{`{{${tool.name}.${tool.output[0]?.name ?? 'column'}}}`}</Code>, filled from the rows.
            </Text>
          </Stack>

          {tool.example && Object.keys(tool.example).length > 0 && (
            <Stack gap={6}>
              <SectionLabel>Example arguments</SectionLabel>
              <Group gap={4}>
                {Object.entries(tool.example).map(([k, v]) => (
                  <Badge key={k} size="sm" variant="outline" tt="none" ff="monospace" fw={400}>
                    {k}: {formatArg(v)}
                  </Badge>
                ))}
              </Group>
            </Stack>
          )}

          {tool.sql && (
            <Stack gap={6}>
              <SectionLabel>SQL</SectionLabel>
              <Code block fz="xs">
                {tool.sql}
              </Code>
            </Stack>
          )}
        </Stack>
      </Accordion.Panel>
    </Accordion.Item>
  );
}

function describeAllowed(p: CatalogTool['parameters'][number]): string {
  const parts: string[] = [];
  if (p.enum) parts.push(p.enum.join(', '));
  if (p.minimum !== undefined) parts.push(`≥ ${p.minimum}`);
  if (p.maximum !== undefined) parts.push(`≤ ${p.maximum}`);
  if (p.default !== undefined) parts.push(`default ${formatArg(p.default)}`);
  return parts.join(' · ') || 'any';
}

function SectionLabel({ children }: { children: string }) {
  return (
    <Text size="xs" fw={600} c="dimmed" tt="uppercase" lts={0.5}>
      {children}
    </Text>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <Text size="xs" c="dimmed">
        {label}
      </Text>
      <Text size="sm" fw={500}>
        {value}
      </Text>
    </div>
  );
}
