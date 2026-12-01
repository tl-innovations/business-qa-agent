import { Container, Stack, Text, Title } from '@mantine/core';
import { ButtonLink } from '../components/links.tsx';

export function NotFoundPage() {
  return (
    <Container size="sm" py="xl">
      <Stack align="center" gap="sm">
        <Title order={3}>Page not found</Title>
        <Text c="dimmed">There&apos;s nothing at this address.</Text>
        <ButtonLink to="/" search={{}}>
          Ask a question
        </ButtonLink>
      </Stack>
    </Container>
  );
}
