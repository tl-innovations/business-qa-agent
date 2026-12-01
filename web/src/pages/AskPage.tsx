import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Kbd,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  Title,
  UnstyledButton,
} from '@mantine/core';
import { IconArrowRight, IconKey, IconSend2 } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import { ButtonLink, UnstyledLink } from '../components/links.tsx';
import { useEffect, useMemo, useRef, useState } from 'react';
import { catalogQuery, healthQuery, isUnauthorized, type Catalog } from '../api/client.ts';
import { timeAgo } from '../lib/format.ts';
import { RunStatusDot } from '../components/RunStatus.tsx';
import { startRun, useRuns } from '../state/runs.ts';
import { openSettings, useSettings } from '../state/settings.ts';

const MAX_LENGTH = 2_000;

export function AskPage() {
  const { q } = useSearch({ from: '/' });
  const [question, setQuestion] = useState(q ?? '');
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const navigate = useNavigate();
  const settings = useSettings();
  const health = useQuery(healthQuery);
  const catalog = useQuery(catalogQuery(settings.token));
  const runs = useRuns();

  useEffect(() => {
    setQuestion(q ?? '');
    inputRef.current?.focus();
  }, [q]);

  const needsToken = health.data?.auth === true && settings.token.trim() === '';
  const trimmed = question.trim();
  const canSend = trimmed !== '' && question.length <= MAX_LENGTH;

  const send = () => {
    if (!canSend) return;
    const id = startRun(trimmed);
    void navigate({ to: '/run/$runId', params: { runId: id }, search: {} });
  };

  const suggestions = useMemo(() => pickSuggestions(catalog.data), [catalog.data]);

  return (
    <Container size="md" py={{ base: 'md', sm: 'xl' }}>
      <Stack gap="xl">
        <Stack gap={6}>
          <Title order={1} fz={{ base: 26, sm: 32 }}>
            Ask about the business
          </Title>
          <Text c="dimmed" maw={620}>
            The agent decides what your question needs, runs the matching database reports and document searches, and
            writes an answer with the figures filled in from the rows. Every step shows on the next page.
          </Text>
        </Stack>

        {(needsToken || isUnauthorized(catalog.error)) && (
          <Alert color="yellow" icon={<IconKey size={18} />} title="This server needs an API token">
            <Group justify="space-between" align="center" gap="sm">
              <Text size="sm">Add the server&apos;s API_TOKEN in Settings to ask questions and see the tools.</Text>
              <Button size="xs" variant="white" color="dark" onClick={() => openSettings()}>
                Add token
              </Button>
            </Group>
          </Alert>
        )}

        <Paper withBorder p="md" radius="lg" shadow="xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              send();
            }}
          >
            <Textarea
              ref={inputRef}
              aria-label="Your question"
              placeholder="e.g. How much open pipeline does each sales rep have right now?"
              value={question}
              onChange={(e) => setQuestion(e.currentTarget.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  send();
                }
              }}
              autosize
              minRows={3}
              maxRows={12}
              variant="unstyled"
              size="md"
              error={question.length > MAX_LENGTH ? `At most ${MAX_LENGTH} characters.` : undefined}
              autoFocus
            />
            <Group justify="space-between" mt="sm" wrap="nowrap">
              <Group gap="xs" visibleFrom="xs">
                <Text size="xs" c="dimmed">
                  <Kbd size="xs">Ctrl</Kbd> + <Kbd size="xs">Enter</Kbd> to send
                </Text>
                <Text size="xs" c={question.length > MAX_LENGTH ? 'red' : 'dimmed'} className="bqa-num">
                  {question.length.toLocaleString()} / {MAX_LENGTH.toLocaleString()}
                </Text>
              </Group>
              <Button type="submit" rightSection={<IconSend2 size={16} />} disabled={!canSend}>
                Ask
              </Button>
            </Group>
          </form>
        </Paper>

        {suggestions.length > 0 && (
          <Stack gap="sm">
            <Group justify="space-between">
              <Text fw={600}>Try asking</Text>
              <ButtonLink
                to="/catalog"
                search={{}}
                variant="subtle"
                size="compact-sm"
                rightSection={<IconArrowRight size={14} />}
              >
                All {catalog.data?.tools.length} tools
              </ButtonLink>
            </Group>
            <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="sm">
              {suggestions.map((s) => (
                <UnstyledButton
                  key={s.question}
                  onClick={() => {
                    setQuestion(s.question);
                    inputRef.current?.focus();
                  }}
                >
                  <Card withBorder padding="sm" radius="md" h="100%">
                    <Text size="sm">{s.question}</Text>
                    <Badge mt={8} size="xs" variant="light" color="gray" ff="monospace" tt="none">
                      {s.tool}
                    </Badge>
                  </Card>
                </UnstyledButton>
              ))}
            </SimpleGrid>
          </Stack>
        )}

        {runs.length > 0 && (
          <Stack gap="xs">
            <Text fw={600}>Recent questions</Text>
            <Paper withBorder radius="md">
              {runs.slice(0, 5).map((run, i) => (
                <UnstyledLink
                  key={run.id}
                  to="/run/$runId"
                  params={{ runId: run.id }}
                  search={{}}
                  display="block"
                  px="md"
                  py="sm"
                  style={i > 0 ? { borderTop: '1px solid var(--mantine-color-default-border)' } : undefined}
                >
                  <Group gap="sm" wrap="nowrap">
                    <RunStatusDot status={run.status} />
                    <Text size="sm" style={{ flex: 1 }} lineClamp={1}>
                      {run.question}
                    </Text>
                    <Text size="xs" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                      {timeAgo(run.createdAt)}
                    </Text>
                  </Group>
                </UnstyledLink>
              ))}
            </Paper>
          </Stack>
        )}
      </Stack>
    </Container>
  );
}

/** First sample question from each tool, up to eight. */
function pickSuggestions(catalog: Catalog | undefined): Array<{ question: string; tool: string }> {
  if (!catalog) return [];
  return catalog.tools
    .filter((t) => t.questions.length > 0)
    .slice(0, 8)
    .map((t) => ({ question: t.questions[0]!, tool: t.name }));
}
