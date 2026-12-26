import { sql } from 'drizzle-orm'
import {
  bigint, boolean, check, date, foreignKey, index, integer, pgTable, primaryKey, text,
  jsonb, timestamp, unique, uniqueIndex, uuid,
} from 'drizzle-orm/pg-core'

const id = () => bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity()
const cents = () => bigint({ mode: 'number' })
const createdAt = () => timestamp('created_at', { withTimezone: true }).notNull().defaultNow()

export const buckets = pgTable('buckets', {
  id: id(),
  name: text().notNull().unique(),
  description: text(),
  kind: text({ enum: ['spend', 'savings'] }).notNull(),
  period: text({ enum: ['monthly', 'yearly'] }),
  startsOn: date().notNull(),
  isFallback: boolean().notNull().default(false),
  archivedAt: timestamp({ withTimezone: true }),
}, t => [
  uniqueIndex('one_fallback').on(t.isFallback).where(sql`${t.isFallback}`),
  check('buckets_kind', sql`${t.kind} in ('spend','savings')`),
  check('buckets_period', sql`${t.period} in ('monthly','yearly')`),
  check('buckets_shape', sql`
    (${t.kind} = 'spend' and (${t.period} is not null or ${t.isFallback}))
    or (${t.kind} = 'savings' and ${t.period} is not null and ${t.period} = 'yearly' and not ${t.isFallback})`),
])

// Labels within a bucket. Budgets and alerts stay on the bucket.
export const subcategories = pgTable('subcategories', {
  id: id(),
  bucketId: bigint({ mode: 'number' }).notNull().references(() => buckets.id),
  name: text().notNull(),
  description: text(),
  archivedAt: timestamp({ withTimezone: true }),
}, t => [
  unique().on(t.bucketId, t.name),
  unique('subcategories_id_bucket').on(t.id, t.bucketId),
])

// Remembered choices: set when an entry is reclassified, applied to later entries.
export const merchantRules = pgTable('merchant_rules', {
  merchantKey: text().primaryKey(),
  bucketId: bigint({ mode: 'number' }).notNull().references(() => buckets.id),
  subcategoryId: bigint({ mode: 'number' }),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.subcategoryId, t.bucketId], foreignColumns: [subcategories.id, subcategories.bucketId] }),
])

// Yearly or monthly amount: the budget (spend) or the target (savings).
export const allocations = pgTable('allocations', {
  bucketId: bigint({ mode: 'number' }).notNull().references(() => buckets.id),
  effectiveFrom: date().notNull(),
  amountCents: cents().notNull(),
}, t => [
  primaryKey({ columns: [t.bucketId, t.effectiveFrom] }),
  check('allocations_amount', sql`${t.amountCents} >= 0`),
])

/** An entry the parser read but did not record yet: it fits no bucket, and the owner is asked whether to create one. */
export interface Proposal {
  type: 'expense' | 'refund'
  amountCents: number
  occurredOn: string
  merchant: string | null
  note: string | null
  category: string
  /** Set once answered, if the entry got a new bucket. */
  created?: boolean
}

export const messages = pgTable('messages', {
  id: id(),
  clientId: uuid().notNull().unique(),
  body: text().notNull(),
  status: text({ enum: ['pending', 'recorded', 'clarify', 'proposal', 'failed'] }).notNull(),
  reply: text(),
  proposal: jsonb().$type<Proposal>(),
  createdAt: createdAt(),
  // when the current attempt took the message, and which attempt that is; a stale attempt cannot record it
  claimedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  attempt: integer().notNull().default(1),
}, t => [
  check('messages_status', sql`${t.status} in ('pending','recorded','clarify','proposal','failed')`),
])

export const entries = pgTable('entries', {
  id: id(),
  bucketId: bigint({ mode: 'number' }).notNull().references(() => buckets.id),
  subcategoryId: bigint({ mode: 'number' }),
  messageId: bigint({ mode: 'number' }).references(() => messages.id),
  type: text({ enum: ['expense', 'refund', 'contribution', 'withdrawal'] }).notNull(),
  amountCents: cents().notNull(),
  occurredOn: date().notNull(),
  merchant: text(),
  note: text(),
  createdAt: createdAt(),
  updatedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
  deletedAt: timestamp({ withTimezone: true }),
}, t => [
  index('entries_bucket_date').on(t.bucketId, t.occurredOn).where(sql`${t.deletedAt} is null`),
  // one entry per message, whatever retries happen
  uniqueIndex('entries_message_id').on(t.messageId),
  check('entries_type', sql`${t.type} in ('expense','refund','contribution','withdrawal')`),
  check('entries_amount', sql`${t.amountCents} > 0`),
  // a subcategory must belong to the entry's bucket
  foreignKey({ columns: [t.subcategoryId, t.bucketId], foreignColumns: [subcategories.id, subcategories.bucketId] }),
])

export const alertRules = pgTable('alert_rules', {
  id: id(),
  bucketId: bigint({ mode: 'number' }).notNull().references(() => buckets.id),
  kind: text({ enum: ['threshold', 'pace', 'milestone', 'behind'] }).notNull(),
  percent: integer().notNull(),
  enabled: boolean().notNull().default(true),
}, t => [
  unique().on(t.bucketId, t.kind, t.percent),
  check('alert_rules_kind', sql`${t.kind} in ('threshold','pace','milestone','behind')`),
  check('alert_rules_percent', sql`${t.percent} > 0`),
])

export const alertsSent = pgTable('alerts_sent', {
  ruleId: bigint({ mode: 'number' }).notNull().references(() => alertRules.id),
  periodStart: date().notNull(),
  sentAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
}, t => [primaryKey({ columns: [t.ruleId, t.periodStart] })])

// Sessions are encrypted cookies (nuxt-auth-utils), so there is no sessions table.
export const passkeys = pgTable('passkeys', {
  credentialId: text().primaryKey(),
  publicKey: text().notNull(),
  counter: bigint({ mode: 'number' }).notNull().default(0),
  backedUp: boolean().notNull().default(false),
  transports: text().array(),
  label: text(),
  createdAt: createdAt(),
})

// One-time codes that allow a passkey to be created. Made on the server by scripts/enroll-token.mjs.
export const enrollmentTokens = pgTable('enrollment_tokens', {
  tokenHash: text().primaryKey(),
  expiresAt: timestamp({ withTimezone: true }).notNull(),
  usedAt: timestamp({ withTimezone: true }),
})

export const pushSubscriptions = pgTable('push_subscriptions', {
  endpoint: text().primaryKey(),
  p256dh: text().notNull(),
  auth: text().notNull(),
  createdAt: createdAt(),
})

// When each scheduled job last finished, so a restart neither repeats nor skips one.
export const jobRuns = pgTable('job_runs', {
  name: text().primaryKey(),
  lastRunOn: date().notNull(),
})
