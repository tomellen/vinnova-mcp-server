#!/usr/bin/env node

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { VinnovaClient } from './vinnova-client.js';
import { callTool, tools } from './tools.js';

const client = new VinnovaClient();

async function serve() {
  const server = new Server(
    { name: 'vinnova-mcp-server', version: '2.0.0' },
    { capabilities: { tools: {} } }
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools }));

  server.setRequestHandler(CallToolRequestSchema, async request => {
    try {
      const { name, arguments: args = {} } = request.params;
      const result = await callTool(client, name, args);
      return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { content: [{ type: 'text', text: JSON.stringify({ error: message }) }], isError: true };
    }
  });

  await server.connect(new StdioServerTransport());
  console.error('Vinnova MCP Server running on stdio');
  await client.warmUp();
}

async function syncOnly() {
  console.error('Hämtar projektdata från Vinnova. Det tar några minuter…');
  await client.sync(true);
  const { projects } = await client.getProjects();
  console.error(`Klart: ${projects.length} projekt sparade.`);
}

const main = process.argv.includes('--sync') ? syncOnly : serve;

main().catch(error => {
  console.error('Fatal error:', error instanceof Error ? error.message : error);
  process.exit(1);
});
