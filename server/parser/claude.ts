import type Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { InvalidParse, outputSchema, resolve, systemPrompt, userPrompt, type Parsed, type ParserContext } from './rules.ts'

export async function parseMessage(client: Anthropic, ctx: ParserContext, message: string): Promise<Parsed> {
  const schema = outputSchema(ctx)
  const { type, schema: jsonSchema } = zodOutputFormat(schema)

  const response = await client.beta.messages.create({
    model: 'claude-sonnet-5-5',
    max_tokens: 4000,
    // if the model declines, the API retries on a fallback model within the same call
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    system: systemPrompt(ctx),
    messages: [{ role: 'user', content: userPrompt(ctx, message) }],
    output_config: { effort: 'low', format: { type, schema: jsonSchema } },
  })

  if (response.stop_reason !== 'end_turn') throw new InvalidParse(`stopped: ${response.stop_reason}`)
  const text = response.content.flatMap(block => (block.type === 'text' ? [block.text] : [])).at(-1)
  let json: unknown
  try {
    json = JSON.parse(text ?? '')
  }
  catch {
    throw new InvalidParse('not JSON')
  }
  const checked = schema.safeParse(json)
  if (!checked.success) throw new InvalidParse('unexpected shape')
  return resolve(ctx, checked.data)
}
