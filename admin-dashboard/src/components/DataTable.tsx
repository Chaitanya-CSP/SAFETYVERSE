import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react';
import { useId, useMemo, useState, type ReactNode } from 'react';

export interface TableColumn<T> {
  key: string;
  label: string;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  align?: 'left' | 'right';
  render: (row: T) => ReactNode;
}

interface DataTableProps<T> {
  caption: string;
  columns: TableColumn<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  emptyContent: ReactNode;
}

/**
 * Accessible semantic data table with keyboard-scrollable region wrapper,
 * proper <th scope="col">, button-inside-th sorting, and aria-live status update.
 */
export function DataTable<T>({
  caption,
  columns,
  rows,
  rowKey,
  emptyContent,
}: DataTableProps<T>) {
  const captionId = useId();
  const [sortKey, setSortKey] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<'ascending' | 'descending'>('ascending');
  const [sortAnnouncement, setSortAnnouncement] = useState('');

  const sortedRows = useMemo(() => {
    if (!sortKey) return rows;
    const col = columns.find((c) => c.key === sortKey);
    if (!col?.sortValue) return rows;
    const factor = sortDir === 'ascending' ? 1 : -1;
    const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
    return [...rows].sort((a, b) => {
      const av = col.sortValue!(a);
      const bv = col.sortValue!(b);
      if (typeof av === 'number' && typeof bv === 'number') {
        return factor * (av - bv);
      }
      return factor * collator.compare(String(av), String(bv));
    });
  }, [columns, rows, sortDir, sortKey]);

  const handleSort = (col: TableColumn<T>) => {
    const nextDir: 'ascending' | 'descending' =
      sortKey === col.key && sortDir === 'ascending' ? 'descending' : 'ascending';
    setSortKey(col.key);
    setSortDir(nextDir);
    setSortAnnouncement(`Sorted by ${col.label}, ${nextDir}, ${rows.length} rows`);
  };

  if (rows.length === 0) {
    return (
      <div>
        <div className="mb-3 sr-only">{caption}</div>
        {emptyContent}
      </div>
    );
  }

  return (
    <div>
      <div role="status" className="visually-hidden">
        {sortAnnouncement}
      </div>
      <div
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        className="overflow-x-auto rounded-[4px] border border-[#D9DEE2]"
      >
        <table className="min-w-[680px] w-full border-collapse bg-white text-left text-sm">
          <caption id={captionId} className="sr-only">
            {caption}
          </caption>
          <thead className="border-b border-[#D9DEE2] bg-[#FAF9F5] text-xs font-semibold uppercase tracking-wide text-[#4C5661]">
            <tr>
              {columns.map((col) => {
                const isActive = sortKey === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={isActive ? sortDir : undefined}
                    className={`${col.sortable ? 'p-0' : 'px-4 py-2.5'} ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                  >
                    {col.sortable ? (
                      <button
                        type="button"
                        aria-description="Sortable"
                        onClick={() => handleSort(col)}
                        className={`flex w-full cursor-pointer items-center gap-1.5 px-4 py-2.5 text-xs font-semibold uppercase tracking-wide text-[#4C5661] hover:bg-[#EFECE4] hover:text-[#171C22] ${col.align === 'right' ? 'justify-end' : 'justify-start'}`}
                      >
                        <span>{col.label}</span>
                        {isActive ? (
                          sortDir === 'ascending' ? (
                            <ArrowUp className="h-3.5 w-3.5 text-[#171C22]" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-[#171C22]" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-[#ECEBE6]">
            {sortedRows.map((row) => (
              <tr key={rowKey(row)} className="hover:bg-[#FAF9F5]">
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 py-3 text-xs text-[#171C22] ${col.align === 'right' ? 'text-right tabular-nums' : 'text-left'}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
