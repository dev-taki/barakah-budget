import { useQuery } from '@tanstack/react-query'
import { useSession } from '@/features/auth/useSession'
import { supabase } from '@/lib/supabase'

export type Role = 'partner' | 'viewer'
export type Household = { id: string; name: string; ownerId: string; ledgerId: string }
export type Member = { userId: string; displayName: string; role: Role; joinedAt: string }

export const myHouseholdKey = ['my-household'] as const
export const membersKey = (householdId: string) => ['household-members', householdId] as const

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}

export const createHousehold = (name: string) => rpc<string>('create_household', { p_name: name })
export const createInvite = (householdId: string, role: Role) =>
  rpc<string>('create_invite', { p_household: householdId, p_role: role })
export const acceptInvite = (token: string) => rpc<string>('accept_invite', { p_token: token })
export const removeMember = (householdId: string, userId: string) =>
  rpc<null>('remove_member', { p_household: householdId, p_user: userId })
export const leaveHousehold = (householdId: string) =>
  rpc<null>('leave_household', { p_household: householdId })

/** The signed-in user's household; a partner membership wins over a viewer one. */
export async function fetchMyHousehold(
  userId: string,
): Promise<{ household: Household; role: Role } | null> {
  const { data, error } = await supabase
    .from('household_members')
    .select('role, household:households(id, name, owner_id)')
    .eq('user_id', userId)
  if (error) throw error
  const rows = (data ?? []) as unknown as {
    role: Role
    household: { id: string; name: string; owner_id: string } | null
  }[]
  const row = rows.find((r) => r.role === 'partner' && r.household) ?? rows.find((r) => r.household)
  if (!row?.household) return null
  const ledger = await supabase
    .from('ledgers')
    .select('id')
    .eq('household_id', row.household.id)
    .single()
  if (ledger.error) throw ledger.error
  return {
    role: row.role,
    household: {
      id: row.household.id,
      name: row.household.name,
      ownerId: row.household.owner_id,
      ledgerId: ledger.data.id as string,
    },
  }
}

export async function fetchMembers(householdId: string): Promise<Member[]> {
  const [members, names] = await Promise.all([
    supabase
      .from('household_members')
      .select('user_id, role, joined_at')
      .eq('household_id', householdId)
      .order('joined_at'),
    supabase
      .from('household_member_names')
      .select('user_id, display_name')
      .eq('household_id', householdId),
  ])
  if (members.error) throw members.error
  if (names.error) throw names.error
  const byId = new Map((names.data ?? []).map((n) => [n.user_id as string, n.display_name as string]))
  return (members.data ?? []).map((m) => ({
    userId: m.user_id as string,
    displayName: byId.get(m.user_id as string) ?? '',
    role: m.role as Role,
    joinedAt: m.joined_at as string,
  }))
}

export function useMyHousehold(): {
  household: Household | null
  role: Role | null
  isLoading: boolean
  isError: boolean
  refetch: () => void
} {
  const { session, loading } = useSession()
  const userId = session?.user.id
  const query = useQuery({
    queryKey: [...myHouseholdKey, userId],
    queryFn: () => fetchMyHousehold(userId!),
    enabled: !!userId,
  })
  return {
    household: query.data?.household ?? null,
    role: query.data?.role ?? null,
    isLoading: loading || (!!userId && query.isPending),
    isError: !!userId && query.isError,
    refetch: () => void query.refetch(),
  }
}

export type ErrorContext = 'create' | 'accept' | 'leave' | 'other'

/** Maps an RPC failure to an i18n key by SQLSTATE code, never by message text. */
export function householdErrorKey(err: unknown, context: ErrorContext): string {
  const code = (err as { code?: string } | null)?.code
  if (code === '23505') return 'errors.alreadyPartner'
  if (code === '42501') return 'errors.notOwner'
  if (code === '22023') {
    if (context === 'create') return 'errors.nameRequired'
    if (context === 'leave') return 'errors.lastPartner'
  }
  if (code === 'P0002' && context === 'accept') return 'errors.invalidInvite'
  return 'errors.generic'
}

/** Accepts a pasted invite link or a bare token and returns the token. */
export function extractInviteToken(input: string): string {
  const trimmed = input.trim()
  const match = /\/invite\/([^/?#\s]+)/.exec(trimmed)
  return match?.[1] ?? trimmed
}
