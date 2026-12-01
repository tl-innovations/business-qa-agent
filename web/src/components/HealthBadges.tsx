import { Badge, Group, HoverCard, Stack, Text } from '@mantine/core';
import { IconDatabase, IconFileText, IconPlugConnectedX } from '@tabler/icons-react';
import { useQuery } from '@tanstack/react-query';
import { healthQuery } from '../api/client.ts';

/** Server status from GET /health: which sources are configured and which models answer. */
export function HealthBadges() {
  const { data, isError, isPending } = useQuery(healthQuery);

  if (isError) {
    return (
      <Badge color="red" variant="light" leftSection={<IconPlugConnectedX size={12} />}>
        Server offline
      </Badge>
    );
  }
  if (isPending) return null;

  return (
    <HoverCard width={320} shadow="md" withArrow openDelay={150}>
      <HoverCard.Target>
        <Group gap={6} wrap="nowrap" visibleFrom="xs" style={{ cursor: 'default' }}>
          <Badge
            variant="light"
            color={data.database ? 'teal' : 'gray'}
            leftSection={<IconDatabase size={12} />}
            visibleFrom="md"
          >
            Database {data.database ? 'on' : 'off'}
          </Badge>
          <Badge
            variant="light"
            color={data.documents ? 'teal' : 'gray'}
            leftSection={<IconFileText size={12} />}
            visibleFrom="md"
          >
            Documents {data.documents ? 'on' : 'off'}
          </Badge>
          <Badge variant="dot" color="teal" hiddenFrom="md">
            Online
          </Badge>
        </Group>
      </HoverCard.Target>
      <HoverCard.Dropdown>
        <Stack gap={6}>
          <Text size="sm" fw={600}>
            Server
          </Text>
          <Text size="sm">
            Database tools: <b>{data.database ? 'configured' : 'not configured'}</b>
          </Text>
          <Text size="sm">
            Document search: <b>{data.documents ? 'configured' : 'not configured'}</b>
          </Text>
          <Text size="sm">
            API token: <b>{data.auth ? 'required' : 'not required'}</b>
          </Text>
          {data.models && (
            <>
              <Text size="sm" fw={600} mt={4}>
                Models
              </Text>
              {data.models.split(' · ').map((part) => (
                <Text key={part} size="xs" ff="monospace">
                  {part}
                </Text>
              ))}
            </>
          )}
        </Stack>
      </HoverCard.Dropdown>
    </HoverCard>
  );
}
