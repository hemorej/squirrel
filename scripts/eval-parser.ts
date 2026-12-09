// Runs the example messages through the real Claude API (billed). pnpm eval:parser
import { readFileSync } from 'node:fs'
import Anthropic from '@anthropic-ai/sdk'
import { parseMessage } from '../server/parser/claude.ts'

const { today, buckets, examples } = JSON.parse(readFileSync(new URL('../shared/fixtures/parser-examples.json', import.meta.url), 'utf8'))
const ctx = { today, timeZone: 'America/Toronto', buckets, merchantRules: [] }
const client = new Anthropic() // reads ANTHROPIC_API_KEY

let failed = 0
for (const { message, expected } of examples) {
  const got = await parseMessage(client, ctx, message)
  const actual: Record<string, unknown> = got.action === 'entry' ? { ...got, date: got.occurredOn } : { ...got }
  const wrong = Object.entries(expected).filter(([key, value]) => actual[key] !== value)
  if (wrong.length) failed++
  console.log(`${wrong.length ? 'FAIL' : 'PASS'}  ${message}`)
  for (const [key, value] of wrong) console.log(`      ${key}: expected ${value}, got ${actual[key]}`)
}
console.log(`${examples.length - failed}/${examples.length} passed`)
process.exitCode = failed ? 1 : 0
