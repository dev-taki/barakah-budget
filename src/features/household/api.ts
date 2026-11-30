import { useQuery } from '@tanstack/react-query'
import { useSession } from '@/features/auth/useSession'
import { supabase } from '@/lib/supabase'
import { selectHousehold, useSelectedHouseholdId } from './selection'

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

export type Membership = { household: Household; role: Role }

/**
 * Every household the signed-in user belongs to: at most one as a partner, any number as a
 * viewer (a mother may run her own household and view her daughter's). The partner one first.
 */
export async function fetchMyMemberships(userId: string): Promise<Membership[]> {
  const { data, error } = await supabase
    .from('household_members')
    .select('role, household:households(id, name, owner_id)')
    .eq('user_id', userId)
  if (error) throw error
  const rows = ((data ?? []) as unknown as {
    role: Role
    household: { id: string; name: string; owner_id: string } | null
  }[]).filter((r) => r.household)
  if (rows.length === 0) return []
  const ledgers = await supabase
    .from('ledgers')
    .select('id, household_id')
    .in('household_id', rows.map((r) => r.household!.id))
  if (ledgers.error) throw ledgers.error
  const ledgerOf = new Map((ledgers.data ?? []).map((l) => [l.household_id as string, l.id as string]))
  return rows
    .filter((r) => ledgerOf.has(r.household!.id))
    .map((r) => ({
      role: r.role,
      household: {
        id: r.household!.id,
        name: r.household!.name,
        ownerId: r.household!.owner_id,
        ledgerId: ledgerOf.get(r.household!.id)!,
      },
    }))
    .sort((a, b) =>
      a.role === b.role ? a.household.name.localeCompare(b.household.name) : a.role === 'partner' ? -1 : 1,
    )
}

/** The membership the ledger shows: the saved choice when it is still valid, else the partner one. */
export function pickMembership(memberships: Membership[], selectedId: string | null): Membership | null {
  return memberships.find((m) => m.household.id === selectedId) ?? memberships[0] ?? null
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
  /** All of the user's households, the partner one first. */
  memberships: Membership[]
  /** The selected household (see pickMembership), and the user's role in it. */
  household: Household | null
  role: Role | null
  /** The household the user runs as a partner, whichever one is selected. */
  partnerHousehold: Household | null
  select: (householdId: string) => void
  isLoading: boolean
  isError: boolean
  refetch: () => void
} {
  const { session, loading } = useSession()
  const userId = session?.user.id
  const selectedId = useSelectedHouseholdId(userId)
  const query = useQuery({
    queryKey: [...myHouseholdKey, userId],
    queryFn: () => fetchMyMemberships(userId!),
    enabled: !!userId,
  })
  const memberships = query.data ?? []
  const current = pickMembership(memberships, selectedId)
  return {
    memberships,
    household: current?.household ?? null,
    role: current?.role ?? null,
    partnerHousehold: memberships.find((m) => m.role === 'partner')?.household ?? null,
    select: (householdId: string) => {
      if (userId) selectHousehold(userId, householdId)
    },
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
