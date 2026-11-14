import { createColumnHelper, tableFeatures, type CellData, type ColumnDef, type RowData, type TableFeatures } from '@tanstack/react-table'

declare module '@tanstack/table-core' {
  interface ColumnMeta<in out TFeatures extends TableFeatures, in out TData extends RowData, TValue extends CellData = CellData> {
    /** Backend sort field (must be in the endpoint's whitelist). Enables header sorting. */
    sortField?: string
    className?: string
    headerClassName?: string
    /** Hide below the xl breakpoint when the table (not the card list) is shown. */
    hideOnTablet?: boolean
  }
}

/** Core-only feature set: data comes pre-sorted and pre-paginated from the server. */
export const tableFeatureSet = tableFeatures({})
export type TableFeatureSet = typeof tableFeatureSet

export function columnHelper<T extends RowData>() {
  return createColumnHelper<TableFeatureSet, T>()
}

// Column value types differ per column, so the list is typed loosely on TValue.
// eslint-disable-next-line typescript/no-explicit-any
export type Columns<T extends RowData> = ColumnDef<TableFeatureSet, T, any>[]
