import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { buildEdgeFunction, buildSetupSql } from './build-setup-sql.mjs'

test('setup.sql is one transaction with every migration in filename order', () => {
  const sql = buildSetupSql()
  assert.ok(sql.startsWith('-- '), 'a header comment names the release')
  assert.match(sql, /^begin;$/m)
  assert.ok(sql.trimEnd().endsWith('commit;'))
  const first = sql.indexOf('0001_core')
  const last = sql.indexOf('0005_reminders')
  assert.ok(first > -1 && last > first)
  const names = [...sql.matchAll(/^-- migration: (\S+)$/gm)].map((m) => m[1])
  assert.deepEqual(names, [...names].sort())
  assert.equal(names.length, 5)
})

test('the committed release/setup.sql is current', () => {
  assert.equal(readFileSync(new URL('../release/setup.sql', import.meta.url), 'utf8'), buildSetupSql())
})

test('the single-file Edge Function inlines the logic module and its committed copy is current', () => {
  const ts = buildEdgeFunction()
  assert.doesNotMatch(ts, /from '\.\/logic/)
  assert.match(ts, /function reminderMessage/)
  assert.match(ts, /Deno\.serve/)
  assert.equal(readFileSync(new URL('../release/send-reminders.ts', import.meta.url), 'utf8'), ts)
})
