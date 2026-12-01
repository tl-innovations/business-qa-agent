import {
  ActionIcon,
  Alert,
  Badge,
  CopyButton,
  Group,
  Paper,
  Skeleton,
  Spoiler,
  Stack,
  Text,
  ThemeIcon,
  Tooltip,
  Typography,
} from '@mantine/core';
import {
  IconAlertTriangle,
  IconCheck,
  IconCopy,
  IconDatabase,
  IconFileText,
  IconPlayerStop,
} from '@tabler/icons-react';
import { AnchorLink } from './links.tsx';
import Markdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import type { Citation } from '../../../src/events.ts';
import { isActive, type RunState } from '../lib/run.ts';

const REMARK_PLUGINS = [remarkGfm];

/** The answer as rendered markdown (raw HTML in it is never rendered), plus its sources. */
export function AnswerView({ run }: { run: RunState }) {
  const active = isActive(run);
  const current = run.steps.toReversed().find((s) => s.status === 'running');

  return (
    <Stack gap="md">
      {run.status === 'failed' && run.error && (
        <Alert color="red" icon={<IconAlertTriangle size={18} />} title="The run failed">
          {run.error}
        </Alert>
      )}
      {run.status === 'canceled' && (
        <Alert color="gray" icon={<IconPlayerStop size={18} />}>
          You stopped this run. {run.answer ? 'The answer below is what had arrived.' : ''}
        </Alert>
      )}

      {run.answer ? (
        <Paper withBorder p={{ base: 'md', sm: 'lg' }} radius="md" pos="relative">
          {!active && (
            <CopyButton value={run.answer} timeout={1500}>
              {({ copied, copy }) => (
                <Tooltip label={copied ? 'Copied' : 'Copy answer (markdown)'} withArrow>
                  <ActionIcon
                    variant="subtle"
                    color={copied ? 'teal' : 'gray'}
                    onClick={copy}
                    pos="absolute"
                    top={8}
                    right={8}
                    aria-label="Copy answer"
                  >
                    {copied ? <IconCheck size={16} /> : <IconCopy size={16} />}
                  </ActionIcon>
                </Tooltip>
              )}
            </CopyButton>
          )}
          <Typography className={`bqa-answer${active ? ' bqa-caret' : ''}`}>
            <Markdown
              remarkPlugins={REMARK_PLUGINS}
              components={{
                a: ({ href, children }) => (
                  <a href={href} target="_blank" rel="noopener noreferrer">
                    {children}
                  </a>
                ),
              }}
            >
              {run.answer}
            </Markdown>
          </Typography>
        </Paper>
      ) : active ? (
        <Paper withBorder p="lg" radius="md">
          <Text size="sm" c="dimmed" mb="sm">
            {current ? `${current.label}…` : 'Starting…'}
          </Text>
          <Skeleton height={10} radius="xl" mb={10} />
          <Skeleton height={10} radius="xl" mb={10} width="92%" />
          <Skeleton height={10} radius="xl" width="70%" />
        </Paper>
      ) : (
        run.status === 'completed' && (
          <Text c="dimmed" size="sm">
            The agent returned an empty answer.
          </Text>
        )
      )}

      {run.result && run.result.citations.length > 0 && <Citations citations={run.result.citations} runId={run.id} />}
    </Stack>
  );
}

function Citations({ citations, runId }: { citations: Citation[]; runId: string }) {
  return (
    <Stack gap="xs">
      <Text fw={600} size="sm">
        Sources
      </Text>
      {citations.map((c) => (
        <Paper key={`${c.kind}:${c.id}`} withBorder p="sm" radius="md">
          <Group gap="sm" wrap="nowrap" align="flex-start">
            <ThemeIcon variant="light" size="md" color={c.kind === 'data' ? 'lagoon' : 'grape'}>
              {c.kind === 'data' ? <IconDatabase size={15} /> : <IconFileText size={15} />}
            </ThemeIcon>
            <Stack gap={2} style={{ flex: 1, minWidth: 0 }}>
              <Group gap={6} wrap="nowrap">
                {c.id !== c.source && (
                  <Badge size="xs" variant="outline" tt="none" ff="monospace">
                    {c.id}
                  </Badge>
                )}
                <Text size="sm" fw={500} ff={c.kind === 'data' ? 'monospace' : undefined} truncate="end">
                  {c.source}
                </Text>
              </Group>
              {c.kind === 'data' ? (
                <Group gap="xs">
                  <Text size="xs" c="dimmed" ff="monospace" truncate="end" style={{ flex: 1 }}>
                    {c.detail}
                  </Text>
                  <AnchorLink
                    to="/run/$runId"
                    params={{ runId }}
                    search={{ tab: 'data' }}
                    hash={`call-${c.id}`}
                    size="xs"
                  >
                    View rows
                  </AnchorLink>
                </Group>
              ) : (
                <Spoiler maxHeight={40} showLabel="More" hideLabel="Less" fz="xs">
                  <Text size="xs" c="dimmed">
                    {c.detail}
                  </Text>
                </Spoiler>
              )}
            </Stack>
          </Group>
        </Paper>
      ))}
    </Stack>
  );
}
