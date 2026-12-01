import { createTheme, type MantineColorsTuple } from '@mantine/core';

/** A deep teal: reads as "data tool", stays legible in both color schemes. */
const lagoon: MantineColorsTuple = [
  '#e3fafc',
  '#c5f1f6',
  '#98e3ec',
  '#66d0de',
  '#3bbacd',
  '#1fa2b8',
  '#0f879c',
  '#0b7285',
  '#085c6c',
  '#044552',
];

export const theme = createTheme({
  primaryColor: 'lagoon',
  primaryShade: { light: 7, dark: 5 },
  colors: { lagoon },
  fontFamily: "'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
  fontFamilyMonospace: "'IBM Plex Mono', ui-monospace, 'Cascadia Code', Consolas, monospace",
  headings: { fontFamily: "'IBM Plex Sans', system-ui, sans-serif", fontWeight: '600' },
  defaultRadius: 'md',
  cursorType: 'pointer',
});
