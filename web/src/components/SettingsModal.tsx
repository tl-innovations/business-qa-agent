import {
  Alert,
  Button,
  Checkbox,
  Divider,
  Group,
  Modal,
  PasswordInput,
  SegmentedControl,
  Stack,
  Switch,
  Text,
  useMantineColorScheme,
} from '@mantine/core';
import { notifications } from '@mantine/notifications';
import { IconKey } from '@tabler/icons-react';
import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { clearRuns, persist } from '../state/runs.ts';
import { getSettings, onOpenSettings, updateSettings } from '../state/settings.ts';

export function SettingsModal() {
  const [opened, setOpened] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [remember, setRemember] = useState(false);
  const [keepHistory, setKeepHistory] = useState(true);
  const { colorScheme, setColorScheme } = useMantineColorScheme();
  const queryClient = useQueryClient();

  useEffect(
    () =>
      onOpenSettings((why) => {
        const s = getSettings();
        setToken(s.token);
        setRemember(s.rememberToken);
        setKeepHistory(s.keepHistory);
        setReason(why);
        setOpened(true);
      }),
    [],
  );

  const save = () => {
    const tokenChanged = token.trim() !== getSettings().token.trim();
    updateSettings({ token: token.trim(), rememberToken: remember, keepHistory });
    persist();
    if (tokenChanged) void queryClient.invalidateQueries({ queryKey: ['catalog'] });
    setOpened(false);
    notifications.show({ message: 'Settings saved.', color: 'teal' });
  };

  return (
    <Modal opened={opened} onClose={() => setOpened(false)} title={<Text fw={600}>Settings</Text>} size="md">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <Stack gap="md">
          {reason && (
            <Alert color="yellow" icon={<IconKey size={18} />}>
              {reason}
            </Alert>
          )}
          <PasswordInput
            label="API token"
            description="The server's API_TOKEN. It is sent only to this server, as a bearer header."
            placeholder="Paste the token"
            value={token}
            onChange={(e) => setToken(e.currentTarget.value)}
            autoComplete="off"
            data-autofocus
          />
          <Checkbox
            label="Remember the token on this device"
            description="Otherwise it is forgotten when you close the tab."
            checked={remember}
            onChange={(e) => setRemember(e.currentTarget.checked)}
          />
          <Divider />
          <Switch
            label="Keep question history in this browser"
            description="Answers and their rows are saved in this browser's storage only."
            checked={keepHistory}
            onChange={(e) => setKeepHistory(e.currentTarget.checked)}
          />
          <Group justify="space-between" align="center">
            <Text size="sm">Color scheme</Text>
            <SegmentedControl
              size="xs"
              value={colorScheme}
              onChange={setColorScheme}
              data={[
                { value: 'auto', label: 'Auto' },
                { value: 'light', label: 'Light' },
                { value: 'dark', label: 'Dark' },
              ]}
            />
          </Group>
          <Group justify="space-between" mt="sm">
            <Button
              variant="subtle"
              color="red"
              onClick={() => {
                clearRuns();
                notifications.show({ message: 'History cleared.' });
              }}
            >
              Clear history
            </Button>
            <Group gap="xs">
              <Button variant="default" onClick={() => setOpened(false)}>
                Cancel
              </Button>
              <Button type="submit">Save</Button>
            </Group>
          </Group>
        </Stack>
      </form>
    </Modal>
  );
}
