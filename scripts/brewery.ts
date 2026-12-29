// Lets Claude Code (or you) read and edit brewery data from the terminal.
//   npm run -s brewery                      list the commands
//   npm run -s brewery -- list_beers
//   npm run -s brewery -- update_beer '{"id":"...","changes":{"abv":5.2}}'
//   npm run -s brewery -- create_beer - < beer.json
import { readFileSync } from 'node:fs'
import { z } from 'zod'
import { Firestore } from '../worker/firestore.ts'
import { tools } from '../worker/tools.ts'

const [name, argument = '{}'] = process.argv.slice(2)
const tool = tools.find((t) => t.name === name)

if (!tool) {
  for (const t of tools) console.log(`${t.name}\n  ${t.description}\n  ${JSON.stringify(z.toJSONSchema(t.input).properties)}\n`)
  process.exit(name ? 1 : 0)
}

try {
  const input = tool.input.parse(JSON.parse(argument === '-' ? readFileSync(0, 'utf8') : argument))
  const db = new Firestore(process.env as { FIREBASE_SERVICE_ACCOUNT: string })
  console.log(JSON.stringify(await tool.run(db, input), null, 2))
} catch (error) {
  console.error(error instanceof z.ZodError ? z.prettifyError(error) : String(error))
  process.exit(1)
}
