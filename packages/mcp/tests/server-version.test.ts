import { readFileSync } from 'node:fs';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { expect, it } from 'vitest';
import { createMdmaMcpServer } from '../src/index.js';

it('reports the package.json version as serverInfo.version', async () => {
  const manifest = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createMdmaMcpServer();
  const client = new Client({ name: 'version-test', version: '0.0.0' });

  await server.connect(serverTransport);
  await client.connect(clientTransport);

  try {
    expect(client.getServerVersion()?.version).toBe(manifest.version);
  } finally {
    await client.close();
  }
});
