import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useInfiniteQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Archive, ArchiveRestore, MoreVertical, Pencil, Search, UserPlus, Users } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { EmptyState } from '@/components/ui/empty-state'
import { Input, NativeSelect } from '@/components/ui/input'
import { Table, TBody, TD, TH, THead, TR } from '@/components/ui/table'
import { useDebounce } from '@/hooks/useDebounce'
import { cn } from '@/lib/utils'
import { errorMessage } from '@/services/api'
import { khata, type CustomerQuery } from '@/services/khata'
import type { Customer } from '@/types'
import { formatDate } from '@/utils/dates'
import { formatPaise } from '@/utils/money'
import { BalanceText } from './Balance'
import { CustomerFormDialog } from './CustomerFormDialog'
import { Avatar, CustomerListSkeleton, CustomerRow } from './CustomerList'

const FILTERS: { key: NonNullable<CustomerQuery['balance']>; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'to_get', label: "You'll get" },
  { key: 'to_give', label: "You'll give" },
  { key: 'settled', label: 'Settled' },
]

export function CustomerBrowser({ manage = false }: { manage?: boolean }) {
  const qc = useQueryClient()
  const [search, setSearch] = useState('')
  const [balance, setBalance] = useState<NonNullable<CustomerQuery['balance']>>('all')
  const [sort, setSort] = useState<NonNullable<CustomerQuery['sort']>>(manage ? 'name' : 'recent')
  const [status, setStatus] = useState<'ACTIVE' | 'ARCHIVED'>('ACTIVE')
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Customer | undefined>()
  const [archiving, setArchiving] = useState<Customer | undefined>()
  const q = useDebounce(search.trim(), 300)

  const params: CustomerQuery = { search: q || undefined, balance: balance === 'all' ? undefined : balance, sort, status, page_size: 25 }
  const query = useInfiniteQuery({
    queryKey: ['customers', params],
    queryFn: ({ pageParam }) => khata.customers({ ...params, page: pageParam }),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.meta.page < last.meta.total_pages ? last.meta.page + 1 : undefined),
  })
  const items = query.data?.pages.flatMap((p) => p.items) ?? []
  const total = query.data?.pages[0]?.meta.total ?? 0

  const toggleArchive = useMutation({
    mutationFn: (c: Customer) => (c.status === 'ACTIVE' ? khata.archiveCustomer(c.id) : khata.restoreCustomer(c.id)),
    onSuccess: (c) => {
      toast.success(c.status === 'ARCHIVED' ? 'Customer archived. History is kept.' : 'Customer restored')
      ;['customers', 'dashboard', 'eligible'].forEach((k) => qc.invalidateQueries({ queryKey: [k] }))
      setArchiving(undefined)
    },
    onError: (e) => toast.error(errorMessage(e)),
  })

  const filtersActive = !!q || balance !== 'all'

  return (
    <Card className="overflow-hidden">
      <div className="flex flex-col gap-3 border-b p-4">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name or mobile"
              className="pl-9"
              type="search"
              enterKeyHint="search"
            />
          </div>
          <Button onClick={() => setAdding(true)} className="shrink-0">
            <UserPlus />
            <span className="hidden sm:inline">Add customer</span>
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="-mx-1 flex gap-1 overflow-x-auto px-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setBalance(f.key)}
                className={cn(
                  'whitespace-nowrap rounded-full border px-3 py-1 text-xs font-medium text-muted',
                  balance === f.key && 'border-primary bg-primary-soft text-primary',
                )}
              >
                {f.label}
              </button>
            ))}
          </div>
          <div className="ml-auto flex gap-2">
            {manage && (
              <NativeSelect
                value={status}
                onChange={(e) => setStatus(e.target.value as 'ACTIVE' | 'ARCHIVED')}
                className="h-8 w-auto text-xs md:text-xs"
                aria-label="Status"
              >
                <option value="ACTIVE">Active</option>
                <option value="ARCHIVED">Archived</option>
              </NativeSelect>
            )}
            <NativeSelect
              value={sort}
              onChange={(e) => setSort(e.target.value as NonNullable<CustomerQuery['sort']>)}
              className="h-8 w-auto text-xs md:text-xs"
              aria-label="Sort"
            >
              <option value="recent">Recent activity</option>
              <option value="balance_desc">Highest due</option>
              <option value="balance_asc">Lowest due</option>
              <option value="name">Name A–Z</option>
              <option value="newest">Newest added</option>
            </NativeSelect>
          </div>
        </div>
      </div>

      {query.isLoading ? (
        <CustomerListSkeleton />
      ) : query.isError ? (
        <div className="p-6 text-center text-sm text-danger">
          {errorMessage(query.error)}{' '}
          <Button variant="link" onClick={() => query.refetch()}>Retry</Button>
        </div>
      ) : items.length === 0 ? (
        filtersActive || status === 'ARCHIVED' ? (
          <EmptyState icon={Search} title="No customers match" description="Try a different search or filter." />
        ) : (
          <EmptyState
            icon={Users}
            title="No customers yet"
            description="Add your first customer to start recording udhaar and payments."
            action={<Button onClick={() => setAdding(true)}><UserPlus /> Add customer</Button>}
          />
        )
      ) : (
        <>
          <p className="px-4 pt-3 text-xs text-muted">{total} customer{total === 1 ? '' : 's'}</p>
          {manage ? (
            <>
              <div className="hidden md:block">
                <Table>
                  <THead>
                    <tr>
                      <TH>Customer</TH>
                      <TH>Mobile</TH>
                      <TH className="text-right">Credit</TH>
                      <TH className="text-right">Paid</TH>
                      <TH className="text-right">Balance</TH>
                      <TH>Last entry</TH>
                      <TH>Reminder</TH>
                      <TH className="w-10" />
                    </tr>
                  </THead>
                  <TBody>
                    {items.map((c) => (
                      <TR key={c.id}>
                        <TD>
                          <Link to={`/customers/${c.id}`} className="flex items-center gap-3 font-medium hover:text-primary">
                            <Avatar name={c.name} />
                            {c.name}
                          </Link>
                        </TD>
                        <TD className="tabular-nums text-muted">{c.mobile_number}</TD>
                        <TD className="text-right tabular-nums">{formatPaise(c.total_credit_paise)}</TD>
                        <TD className="text-right tabular-nums">{formatPaise(c.total_debit_paise)}</TD>
                        <TD><BalanceText paise={c.balance_paise} /></TD>
                        <TD className="text-muted">{formatDate(c.last_transaction_at)}</TD>
                        <TD className="text-xs text-muted">
                          {c.reminder_enabled ? (c.preferred_channel === 'SMS' ? 'SMS' : 'WhatsApp') : 'Off'}
                        </TD>
                        <TD>
                          <RowMenu c={c} onEdit={() => setEditing(c)} onArchive={() => setArchiving(c)} />
                        </TD>
                      </TR>
                    ))}
                  </TBody>
                </Table>
              </div>
              <div className="divide-y md:hidden">
                {items.map((c) => (
                  <div key={c.id} className="flex items-center">
                    <div className="min-w-0 flex-1"><CustomerRow c={c} /></div>
                    <div className="pr-2"><RowMenu c={c} onEdit={() => setEditing(c)} onArchive={() => setArchiving(c)} /></div>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="divide-y">
              {items.map((c) => <CustomerRow key={c.id} c={c} />)}
            </div>
          )}
          {query.hasNextPage && (
            <div className="border-t p-3 text-center">
              <Button variant="ghost" loading={query.isFetchingNextPage} onClick={() => query.fetchNextPage()}>
                Load more
              </Button>
            </div>
          )}
        </>
      )}

      <CustomerFormDialog open={adding} onOpenChange={setAdding} />
      <CustomerFormDialog open={!!editing} onOpenChange={(v) => !v && setEditing(undefined)} customer={editing} />
      <ConfirmDialog
        open={!!archiving}
        onOpenChange={(v) => !v && setArchiving(undefined)}
        title={archiving?.status === 'ACTIVE' ? `Archive ${archiving?.name}?` : `Restore ${archiving?.name}?`}
        description={
          archiving?.status === 'ACTIVE'
            ? 'They will be hidden from your list and reminders. All entries stay saved and you can restore them any time.'
            : 'They will appear in your list and reminders again.'
        }
        confirmLabel={archiving?.status === 'ACTIVE' ? 'Archive' : 'Restore'}
        danger={archiving?.status === 'ACTIVE'}
        loading={toggleArchive.isPending}
        onConfirm={() => archiving && toggleArchive.mutate(archiving)}
      />
    </Card>
  )
}

function RowMenu({ c, onEdit, onArchive }: { c: Customer; onEdit: () => void; onArchive: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={`Actions for ${c.name}`}>
          <MoreVertical />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuItem onSelect={onEdit}><Pencil /> Edit</DropdownMenuItem>
        <DropdownMenuItem onSelect={onArchive}>
          {c.status === 'ACTIVE' ? <><Archive /> Archive</> : <><ArchiveRestore /> Restore</>}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
