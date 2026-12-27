import type { ReactNode } from "react";
import { Icon } from "./icons";

export interface Column<R> {
  key: string;
  header: ReactNode;
  /** Right-aligns and applies tabular numerals. Every money column sets this. */
  numeric?: boolean;
  width?: string | number;
  sortable?: boolean;
  /**
   * Classes for this column's cells. The reason it exists: a table where every
   * other column has a fixed `width` needs one column to absorb what is left and
   * truncate, and the only thing that makes a table cell shrink below its content
   * is `max-width: 0` on the cell itself - which no `render` function can reach.
   */
  className?: string;
  render?: (row: R) => ReactNode;
  /** Renders this column's cell in the footer, when it differs from `render` -
   *  a total does not read its value off the same field a body row does. */
  footer?: (row: R) => ReactNode;
}

/** A sortable, selectable table with typed columns - the richer alternative to
 *  the plain `Table` for a list that wants sorting, row selection, or a click
 *  handler on each row. Ported from the design system's `DataTable`. */
export function DataTable<R extends { id?: string | number }>({
  columns,
  rows,
  caption,
  sort,
  onSort,
  onRowClick,
  selectedId,
  stickyFirst = false,
  footer,
  className = "",
  style,
}: {
  columns: Column<R>[];
  rows: R[];
  /** Describes the table for screen readers. */
  caption?: string;
  sort?: { key: string; dir: "asc" | "desc" };
  onSort?: (key: string) => void;
  onRowClick?: (row: R) => void;
  selectedId?: string | number;
  /**
   * Freezes the first column while the rest scrolls sideways. For a table that is
   * wider than the screen by design - a year of months across, a category down - the
   * row label is the only thing that says which row you are reading.
   */
  stickyFirst?: boolean;
  /**
   * Total rows, rendered through the same columns into a real `<tfoot>`. Each
   * column reads its footer cell via `Column.footer(row)` when given, falling
   * back to `render` - a footer row is a real `R`, not markup, so the same
   * column definitions describe both.
   */
  footer?: R[];
  className?: string;
  style?: React.CSSProperties;
}) {
  return (
    <div className={`bt-table-wrap ${className}`} style={style}>
      <table className={`bt-table ${stickyFirst ? "bt-table--sticky-first" : ""}`.trim()}>
        <caption className="bt-sr">{caption || "Tabel"}</caption>
        <thead>
          <tr>
            {columns.map((c) => {
              const aria = sort?.key === c.key ? (sort.dir === "asc" ? "ascending" : "descending") : "none";
              return (
                <th
                  key={c.key}
                  className={`${c.numeric ? "bt-num" : ""} ${c.className ?? ""}`.trim() || undefined}
                  style={c.width ? { width: c.width } : undefined}
                  scope="col"
                  aria-sort={c.sortable ? (aria as React.AriaAttributes["aria-sort"]) : undefined}
                >
                  {c.sortable ? (
                    <button className="bt-table__sort" type="button" onClick={() => onSort?.(c.key)}>
                      {c.header}
                      <Icon
                        name={sort?.key === c.key ? (sort.dir === "asc" ? "chevron-up" : "chevron-down") : "chevron-down"}
                        size={12}
                        style={sort?.key === c.key ? undefined : { opacity: 0.35 }}
                      />
                    </button>
                  ) : (
                    c.header
                  )}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr
              key={r.id ?? i}
              aria-selected={selectedId !== undefined && selectedId === r.id ? "true" : undefined}
              onClick={onRowClick ? () => onRowClick(r) : undefined}
              style={onRowClick ? { cursor: "pointer" } : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} className={`${c.numeric ? "bt-num" : ""} ${c.className ?? ""}`.trim() || undefined}>
                  {c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "")}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
        {footer && footer.length > 0 && (
          <tfoot>
            {footer.map((r, i) => (
              <tr key={r.id ?? i}>
                {columns.map((c) => (
                  <td key={c.key} className={`${c.numeric ? "bt-num" : ""} ${c.className ?? ""}`.trim() || undefined}>
                    {c.footer ? c.footer(r) : c.render ? c.render(r) : String((r as Record<string, unknown>)[c.key] ?? "")}
                  </td>
                ))}
              </tr>
            ))}
          </tfoot>
        )}
      </table>
    </div>
  );
}
