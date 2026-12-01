import { useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';
import type { MergeOptions } from '../lib/format.ts';
import { useSettings } from '../state/settings.ts';
import { catalogQuery } from './client.ts';

/** The server's LOCALE, CURRENCY and TIMEZONE (from /tools), so tables match the answer text. */
export function useFormat(): MergeOptions {
  const { token } = useSettings();
  const { data } = useQuery(catalogQuery(token));
  return useMemo(
    () =>
      data?.format ?? {
        locale: navigator.language || 'en-US',
        currency: 'USD',
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      },
    [data?.format],
  );
}
