import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import type { Firestore } from './firestore.ts'
import { tools } from './tools.ts'

export async function handleMcp(request: Request, db: Firestore): Promise<Response> {
  // Stateless: a fresh server per request, as Workers keep no memory between them.
  const server = new McpServer(
    { name: 'avrux-brewery', version: '1.0.0' },
    { instructions: "Sean's home brewery: private beer recipes, public sales and customer orders. The site is in Hebrew." },
  )
  for (const tool of tools) {
    server.registerTool(
      tool.name,
      {
        description: tool.description,
        inputSchema: tool.input,
        annotations: { readOnlyHint: tool.readOnly, openWorldHint: false },
      },
      async (input: unknown) => {
        try {
          return { content: [{ type: 'text' as const, text: JSON.stringify(await tool.run(db, input), null, 2) }] }
        } catch (error) {
          return { isError: true, content: [{ type: 'text' as const, text: String(error) }] }
        }
      },
    )
  }
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  await server.connect(transport)
  return transport.handleRequest(request)
}
