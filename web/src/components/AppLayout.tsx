import {
  ActionIcon,
  AppShell,
  Badge,
  Burger,
  Button,
  Group,
  ScrollArea,
  Stack,
  Text,
  ThemeIcon,
  Title,
  Tooltip,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core';
import { useDisclosure } from '@mantine/hooks';
import {
  IconBook2,
  IconMessageQuestion,
  IconMoon,
  IconPlus,
  IconSettings,
  IconSun,
  IconTrash,
} from '@tabler/icons-react';
import { Outlet, useNavigate, useRouterState } from '@tanstack/react-router';
import { NavLinkLink, UnstyledLink } from './links.tsx';
import { useEffect } from 'react';
import { clearRuns, useRuns } from '../state/runs.ts';
import { openSettings } from '../state/settings.ts';
import { HealthBadges } from './HealthBadges.tsx';
import { RunStatusDot } from './RunStatus.tsx';
import { SettingsModal } from './SettingsModal.tsx';
import { timeAgo } from '../lib/format.ts';

export function AppLayout() {
  const [opened, { toggle, close }] = useDisclosure();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(close, [pathname, close]);

  return (
    <AppShell
      header={{ height: 56 }}
      navbar={{ width: 290, breakpoint: 'sm', collapsed: { mobile: !opened } }}
      padding={{ base: 'sm', sm: 'lg' }}
    >
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Burger opened={opened} onClick={toggle} hiddenFrom="sm" size="sm" aria-label="Toggle navigation" />
            <UnstyledLink to="/" aria-label="Business QA home">
              <Group gap={8} wrap="nowrap">
                <ThemeIcon size={30} radius="md" variant="filled">
                  <IconMessageQuestion size={18} stroke={2} />
                </ThemeIcon>
                <Title order={4} fw={600} visibleFrom="xs">
                  Business QA
                </Title>
              </Group>
            </UnstyledLink>
          </Group>
          <Group gap="xs" wrap="nowrap">
            <HealthBadges />
            <ColorSchemeToggle />
            <SettingsButton />
          </Group>
        </Group>
      </AppShell.Header>

      <AppShell.Navbar>
        <Sidebar />
      </AppShell.Navbar>

      <AppShell.Main>
        <Outlet />
      </AppShell.Main>
      <SettingsModal />
    </AppShell>
  );
}

function Sidebar() {
  const runs = useRuns();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });

  return (
    <>
      <AppShell.Section p="md" pb="xs">
        <Stack gap={6}>
          <Button
            leftSection={<IconPlus size={16} />}
            fullWidth
            onClick={() => void navigate({ to: '/', search: {} })}
            variant={pathname === '/' ? 'filled' : 'light'}
          >
            New question
          </Button>
          <NavLinkLink
            to="/catalog"
            search={{}}
            label="Tool catalog"
            description="What the agent can look up"
            leftSection={<IconBook2 size={18} />}
            active={pathname === '/catalog'}
          />
        </Stack>
      </AppShell.Section>
      <Group justify="space-between" px="md" pt="xs" pb={4}>
        <Text size="xs" fw={600} c="dimmed" tt="uppercase" lts={0.5}>
          History
        </Text>
        {runs.length > 0 && (
          <Tooltip label="Clear history">
            <ActionIcon variant="subtle" color="gray" size="sm" onClick={clearRuns} aria-label="Clear history">
              <IconTrash size={14} />
            </ActionIcon>
          </Tooltip>
        )}
      </Group>
      <AppShell.Section grow component={ScrollArea} px="xs" pb="md">
        {runs.length === 0 ? (
          <Text size="sm" c="dimmed" px="sm">
            Questions you ask show up here.
          </Text>
        ) : (
          runs.map((run) => (
            <NavLinkLink
              key={run.id}
              to="/run/$runId"
              params={{ runId: run.id }}
              search={{}}
              className="bqa-history-link"
              active={pathname === `/run/${run.id}`}
              leftSection={<RunStatusDot status={run.status} />}
              label={
                <Text size="sm" lineClamp={2}>
                  {run.question}
                </Text>
              }
              description={timeAgo(run.createdAt)}
            />
          ))
        )}
      </AppShell.Section>
      <AppShell.Section px="md" py="xs" style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
        <Group gap={6}>
          <Badge size="xs" variant="light" color="gray">
            {runs.length} saved
          </Badge>
          <Text size="xs" c="dimmed">
            History stays in this browser.
          </Text>
        </Group>
      </AppShell.Section>
    </>
  );
}

function ColorSchemeToggle() {
  const { setColorScheme } = useMantineColorScheme();
  const computed = useComputedColorScheme('light', { getInitialValueInEffect: true });
  const next = computed === 'dark' ? 'light' : 'dark';
  return (
    <Tooltip label={`Switch to ${next} mode`}>
      <ActionIcon
        variant="default"
        size="lg"
        onClick={() => setColorScheme(next)}
        aria-label={`Switch to ${next} mode`}
      >
        {computed === 'dark' ? <IconSun size={18} /> : <IconMoon size={18} />}
      </ActionIcon>
    </Tooltip>
  );
}

function SettingsButton() {
  return (
    <Tooltip label="Settings">
      <ActionIcon variant="default" size="lg" onClick={() => openSettings()} aria-label="Settings">
        <IconSettings size={18} />
      </ActionIcon>
    </Tooltip>
  );
}
