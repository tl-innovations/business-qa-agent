import {
  Badge,
  Box,
  Button,
  Card,
  Container,
  Grid,
  Group,
  Menu,
  ActionIcon,
  Stack,
  Tabs,
  Text,
  Title,
  Tooltip,
} from '@mantine/core';
import {
  IconCode,
  IconDatabase,
  IconDots,
  IconListDetails,
  IconMessage,
  IconPencil,
  IconPlayerStop,
  IconRefresh,
  IconTrash,
} from '@tabler/icons-react';
import { useNavigate, useParams, useSearch } from '@tanstack/react-router';
import { ButtonLink } from '../components/links.tsx';
import { useEffect } from 'react';
import { useFormat } from '../api/useFormat.ts';
import { AnswerView } from '../components/AnswerView.tsx';
import { DataResults } from '../components/DataResults.tsx';
import { EventLog } from '../components/EventLog.tsx';
import { RunStatusBadge } from '../components/RunStatus.tsx';
import { StepTimeline } from '../components/StepTimeline.tsx';
import { TemplateView } from '../components/TemplateView.tsx';
import { formatDuration, timeAgo } from '../lib/format.ts';
import { isActive } from '../lib/run.ts';
import type { RunTab } from '../router.tsx';
import { cancelRun, removeRun, startRun, useRun } from '../state/runs.ts';

export function RunPage() {
  const { runId } = useParams({ from: '/run/$runId' });
  const { tab = 'answer' } = useSearch({ from: '/run/$runId' });
  const navigate = useNavigate();
  const run = useRun(runId);
  const format = useFormat();

  // "View rows" links land on the data tab with #call-<id>; scroll that card into view.
  useEffect(() => {
    if (tab !== 'data' || !window.location.hash) return;
    const target = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    target?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [tab, runId]);

  if (!run) {
    return (
      <Container size="sm" py="xl">
        <Stack align="center" gap="sm">
          <Title order={3}>This question isn&apos;t in this browser&apos;s history</Title>
          <Text c="dimmed" ta="center">
            Runs are kept in the browser that asked them, and only while history is on.
          </Text>
          <ButtonLink to="/" search={{}}>
            Ask a question
          </ButtonLink>
        </Stack>
      </Container>
    );
  }

  const active = isActive(run);
  const dataCount = run.result?.data.length ?? 0;
  const setTab = (next: string | null) =>
    void navigate({
      to: '/run/$runId',
      params: { runId },
      search: next && next !== 'answer' ? { tab: next as RunTab } : {},
      replace: true,
    });

  return (
    <Container size="xl" px={0}>
      <Stack gap="lg">
        <Group justify="space-between" align="flex-start" gap="md">
          <Stack gap={6} style={{ minWidth: 0, flex: '1 1 320px' }}>
            <Title order={2} fz={{ base: 20, sm: 24 }} fw={600} style={{ overflowWrap: 'anywhere' }}>
              {run.question}
            </Title>
            <Group gap="xs">
              <RunStatusBadge status={run.status} />
              {run.durationMs !== null && (
                <Text size="xs" c="dimmed" className="bqa-num">
                  {formatDuration(run.durationMs)}
                </Text>
              )}
              <Text size="xs" c="dimmed">
                · asked {timeAgo(run.createdAt)}
              </Text>
              {run.serverRunId && (
                <Tooltip label="Server run id (matches the server log)">
                  <Badge size="xs" variant="outline" color="gray" tt="none" ff="monospace">
                    {run.serverRunId.slice(0, 8)}
                  </Badge>
                </Tooltip>
              )}
            </Group>
          </Stack>
          <Group gap="xs" wrap="nowrap">
            {active ? (
              <Button
                color="red"
                variant="light"
                leftSection={<IconPlayerStop size={16} />}
                onClick={() => cancelRun(run.id)}
              >
                Stop
              </Button>
            ) : (
              <Button
                variant="light"
                leftSection={<IconRefresh size={16} />}
                onClick={() => {
                  const id = startRun(run.question);
                  void navigate({ to: '/run/$runId', params: { runId: id }, search: {} });
                }}
              >
                Ask again
              </Button>
            )}
            <Menu position="bottom-end" withinPortal>
              <Menu.Target>
                <ActionIcon variant="default" size="lg" aria-label="More actions">
                  <IconDots size={18} />
                </ActionIcon>
              </Menu.Target>
              <Menu.Dropdown>
                <Menu.Item
                  leftSection={<IconPencil size={15} />}
                  onClick={() => void navigate({ to: '/', search: { q: run.question } })}
                >
                  Edit question
                </Menu.Item>
                <Menu.Item
                  color="red"
                  leftSection={<IconTrash size={15} />}
                  onClick={() => {
                    removeRun(run.id);
                    void navigate({ to: '/', search: {} });
                  }}
                >
                  Delete from history
                </Menu.Item>
              </Menu.Dropdown>
            </Menu>
          </Group>
        </Group>

        <Grid gap="lg">
          <Grid.Col span={{ base: 12, lg: 8 }}>
            <Tabs value={tab} onChange={setTab} keepMounted={false}>
              <Tabs.List mb="md">
                <Tabs.Tab value="answer" leftSection={<IconMessage size={15} />}>
                  Answer
                </Tabs.Tab>
                <Tabs.Tab
                  value="data"
                  leftSection={<IconDatabase size={15} />}
                  rightSection={
                    dataCount > 0 ? (
                      <Badge size="xs" variant="light" circle>
                        {dataCount}
                      </Badge>
                    ) : undefined
                  }
                >
                  Data
                </Tabs.Tab>
                <Tabs.Tab value="template" leftSection={<IconCode size={15} />}>
                  Template
                </Tabs.Tab>
                <Tabs.Tab value="events" leftSection={<IconListDetails size={15} />}>
                  Events
                </Tabs.Tab>
              </Tabs.List>
              <Tabs.Panel value="answer">
                <AnswerView run={run} />
              </Tabs.Panel>
              <Tabs.Panel value="data">
                {run.result ? (
                  <DataResults data={run.result.data} format={format} rowsDropped={run.rowsDropped === true} />
                ) : (
                  <Text size="sm" c="dimmed">
                    {active ? 'Rows show here when the run finishes.' : 'This run returned no data.'}
                  </Text>
                )}
              </Tabs.Panel>
              <Tabs.Panel value="template">
                <TemplateView result={run.result} />
              </Tabs.Panel>
              <Tabs.Panel value="events">
                <EventLog run={run} />
              </Tabs.Panel>
            </Tabs>
          </Grid.Col>
          <Grid.Col span={{ base: 12, lg: 4 }}>
            <Box className="bqa-sticky">
              <Card withBorder radius="md" padding="md">
                <Text fw={600} size="sm" mb="md">
                  Steps
                </Text>
                <StepTimeline steps={run.steps} waiting={active} />
              </Card>
            </Box>
          </Grid.Col>
        </Grid>
      </Stack>
    </Container>
  );
}
