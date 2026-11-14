import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { ApiError } from '@/services/apiError'
import { columnHelper, type Columns } from './columns'
import { DataTable } from './DataTable'
import { SearchInput } from './TableToolbar'

interface Row {
  id: string
  name: string
}
const col = columnHelper<Row>()
const columns: Columns<Row> = [col.accessor('name', { header: 'Name', meta: { sortField: 'name' } })]

describe('DataTable', () => {
  it('shows a loading skeleton', () => {
    render(<DataTable columns={columns} data={undefined} getRowId={(r) => r.id} isLoading />)
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  })

  it('shows an empty state, and a different one when filters are active', () => {
    const { rerender } = render(<DataTable columns={columns} data={[]} getRowId={(r) => r.id} emptyTitle="No residents yet" />)
    expect(screen.getByText('No residents yet')).toBeInTheDocument()
    rerender(<DataTable columns={columns} data={[]} getRowId={(r) => r.id} filtered />)
    expect(screen.getByText('No matching results')).toBeInTheDocument()
  })

  it('shows the backend message on errors and offers retry', async () => {
    const onRetry = vi.fn()
    render(<DataTable columns={columns} data={undefined} getRowId={(r) => r.id} error={new ApiError({ kind: 'server' })} onRetry={onRetry} />)
    expect(screen.getByRole('alert')).toHaveTextContent(/something went wrong on the server/i)
    await userEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('paginates and sorts through the backend parameters', async () => {
    const onPageChange = vi.fn()
    const onSortChange = vi.fn()
    render(
      <DataTable
        columns={columns}
        data={[{ id: '1', name: 'Aarav' }]}
        getRowId={(r) => r.id}
        sort={undefined}
        onSortChange={onSortChange}
        pagination={{ page: 0, size: 20, totalElements: 45, totalPages: 3, onPageChange }}
      />,
    )
    expect(screen.getByText(/of/)).toHaveTextContent('Showing 1–20 of 45')
    await userEvent.click(screen.getByRole('button', { name: /next page/i }))
    expect(onPageChange).toHaveBeenCalledWith(1)
    await userEvent.click(screen.getByRole('button', { name: /name/i }))
    expect(onSortChange).toHaveBeenCalledWith('name,asc')
  })
})

describe('SearchInput', () => {
  it('debounces typing before searching', async () => {
    const onChange = vi.fn()
    render(<SearchInput value="" onChange={onChange} />)
    await userEvent.type(screen.getByRole('searchbox'), 'A-12')
    expect(onChange).not.toHaveBeenCalled()
    await waitFor(() => expect(onChange).toHaveBeenCalledWith('A-12'), { timeout: 2000 })
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})
