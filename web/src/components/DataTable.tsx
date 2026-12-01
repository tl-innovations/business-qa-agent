import { Button, Group, Pagination, Select, Table, Text, TextInput, UnstyledButton } from '@mantine/core';
import { IconArrowDown, IconArrowUp, IconArrowsSort, IconDownload, IconSearch } from '@tabler/icons-react';
import {
  columnFilteringFeature,
  createFilteredRowModel,
  createPaginatedRowModel,
  createSortedRowModel,
  globalFilteringFeature,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type FilterFn,
  type SortFn,
} from '@tanstack/react-table';
import { useMemo } from 'react';
import type { OutputField } from '../../../src/tools/database/definitions.ts';
import { toText } from '../../../src/text.ts';
import { csvFileName, toCsv } from '../lib/csv.ts';
import { downloadText } from '../lib/download.ts';
import { compareSortable, formatValue, NUMERIC_FORMATS, sortableValue, type MergeOptions } from '../lib/format.ts';

type Row = Record<string, unknown>;

const features = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  rowPaginationFeature,
  filteredRowModel: createFilteredRowModel(),
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
});

type Features = typeof features;

const compareCells: SortFn<Features, Row> = (a, b, columnId) =>
  compareSortable(a.getValue<number | string | undefined>(columnId), b.getValue<number | string | undefined>(columnId));

const PAGE_SIZES = ['10', '25', '50', '100'];

export interface DataTableProps {
  fields: OutputField[];
  rows: Row[];
  format: MergeOptions;
  /** CSV download name; the export holds the filtered, sorted rows (all pages). */
  csvName: string;
}

/** One tool call's rows: values formatted like the answer, sortable, searchable, paged. */
export function DataTable({ fields, rows, format, csvName }: DataTableProps) {
  const columns = useMemo<ColumnDef<Features, Row>[]>(
    () =>
      fields.map((field) => ({
        id: field.name,
        header: field.label ?? field.name,
        accessorFn: (row: Row) => sortableValue(row[field.name], field.format),
        cell: ({ row }) => formatValue(row.original[field.name], field.format ?? 'text', format),
        sortFn: compareCells,
        sortUndefined: 'last' as const,
      })),
    [fields, format],
  );

  const globalFilterFn = useMemo<FilterFn<Features, Row>>(
    () => (row, columnId, filterValue: unknown) => {
      const needle = (typeof filterValue === 'string' ? filterValue : '').trim().toLowerCase();
      if (!needle) return true;
      const field = fields.find((f) => f.name === columnId);
      const raw = row.original[columnId];
      if (raw === null || raw === undefined) return false;
      const shown = formatValue(raw, field?.format ?? 'text', format);
      return shown.toLowerCase().includes(needle) || toText(raw).toLowerCase().includes(needle);
    },
    [fields, format],
  );

  const table = useTable({
    features,
    columns,
    data: rows,
    globalFilterFn,
    getColumnCanGlobalFilter: () => true,
    initialState: { pagination: { pageIndex: 0, pageSize: 10 } },
  });

  const numeric = useMemo(
    () => new Set(fields.filter((f) => f.format && NUMERIC_FORMATS.has(f.format)).map((f) => f.name)),
    [fields],
  );
  const { pagination, globalFilter } = table.state;
  const shown = table.getPrePaginatedRowModel().rows.length;
  const first = shown === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const last = Math.min(shown, (pagination.pageIndex + 1) * pagination.pageSize);

  return (
    <>
      <Group justify="space-between" mb="xs" gap="xs">
        {rows.length > 10 ? (
          <TextInput
            size="xs"
            w={260}
            placeholder="Filter rows"
            aria-label="Filter rows"
            leftSection={<IconSearch size={14} />}
            value={typeof globalFilter === 'string' ? globalFilter : ''}
            onChange={(e) => {
              table.setGlobalFilter(e.currentTarget.value);
              table.setPageIndex(0);
            }}
          />
        ) : (
          <span />
        )}
        {rows.length > 0 && (
          <Button
            size="compact-xs"
            variant="default"
            leftSection={<IconDownload size={13} />}
            onClick={() =>
              downloadText(
                csvFileName(csvName),
                toCsv(
                  fields,
                  table.getPrePaginatedRowModel().rows.map((r) => r.original),
                ),
                'text/csv;charset=utf-8',
              )
            }
          >
            CSV
          </Button>
        )}
      </Group>
      <Table.ScrollContainer minWidth={Math.min(720, fields.length * 140)} type="native">
        <Table striped highlightOnHover verticalSpacing={6} fz="sm" className="bqa-num">
          <Table.Thead>
            {table.getHeaderGroups().map((group) => (
              <Table.Tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted();
                  const field = fields.find((f) => f.name === header.column.id);
                  return (
                    <Table.Th
                      key={header.id}
                      ta={numeric.has(header.column.id) ? 'right' : 'left'}
                      style={{ whiteSpace: 'nowrap' }}
                      aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'}
                    >
                      <UnstyledButton
                        onClick={header.column.getToggleSortingHandler()}
                        title={field?.description}
                        fz="sm"
                        fw={600}
                      >
                        <Group
                          gap={4}
                          wrap="nowrap"
                          justify={numeric.has(header.column.id) ? 'flex-end' : 'flex-start'}
                        >
                          <table.FlexRender header={header} />
                          {sorted === 'asc' ? (
                            <IconArrowUp size={13} />
                          ) : sorted === 'desc' ? (
                            <IconArrowDown size={13} />
                          ) : (
                            <IconArrowsSort size={13} opacity={0.35} />
                          )}
                        </Group>
                      </UnstyledButton>
                    </Table.Th>
                  );
                })}
              </Table.Tr>
            ))}
          </Table.Thead>
          <Table.Tbody>
            {table.getRowModel().rows.map((row) => (
              <Table.Tr key={row.id}>
                {row.getAllCells().map((cell) => (
                  <Table.Td
                    key={cell.id}
                    ta={numeric.has(cell.column.id) ? 'right' : 'left'}
                    style={{ whiteSpace: 'nowrap' }}
                  >
                    <table.FlexRender cell={cell} />
                  </Table.Td>
                ))}
              </Table.Tr>
            ))}
            {shown === 0 && (
              <Table.Tr>
                <Table.Td colSpan={fields.length}>
                  <Text size="sm" c="dimmed" ta="center" py="sm">
                    {rows.length === 0 ? 'No rows.' : 'No rows match the filter.'}
                  </Text>
                </Table.Td>
              </Table.Tr>
            )}
          </Table.Tbody>
        </Table>
      </Table.ScrollContainer>
      {shown > 10 && (
        <Group justify="space-between" mt="sm" gap="xs">
          <Text size="xs" c="dimmed" className="bqa-num">
            Rows {first.toLocaleString()}–{last.toLocaleString()} of {shown.toLocaleString()}
          </Text>
          <Group gap="xs">
            <Select
              size="xs"
              w={84}
              data={PAGE_SIZES}
              value={String(pagination.pageSize)}
              onChange={(v) => {
                table.setPageSize(Number(v ?? 10));
                table.setPageIndex(0);
              }}
              aria-label="Rows per page"
              allowDeselect={false}
            />
            <Pagination
              size="sm"
              total={table.getPageCount()}
              value={pagination.pageIndex + 1}
              onChange={(page) => table.setPageIndex(page - 1)}
            />
          </Group>
        </Group>
      )}
    </>
  );
}
