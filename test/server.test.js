import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { VinnovaClient, mergeProjects } from '../build/vinnova-client.js';
import { callTool } from '../build/tools.js';
import { stripHtml } from '../build/query.js';

const project = (id, extra = {}) => ({
  Diarienummer: id,
  'Ärenderubrik': 'Titel',
  KoordinatorOrg: 'MALMÖ STAD',
  BeviljatBidrag: 100,
  ProjektStart: '2023-05-01T00:00:00',
  ...extra,
});

const data = [
  project('2023-00001', { MalSvenska: '<p>H&aring;llbar energi</p>' }),
  project('2024-00002', { KoordinatorOrg: 'Malmö stad', ProjektStart: '2024-01-01T00:00:00', BeviljatBidrag: 300 }),
  project('2022-00003', { KoordinatorOrg: 'RISE', ProjektStart: '2022-12-31T00:00:00' }),
];

async function withClient(fetcher, run) {
  const dir = await mkdtemp(join(tmpdir(), 'vinnova-'));
  try {
    await run(new VinnovaClient(dir, fetcher), dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('sökning filtrerar på organisation, sökord och projektstart', () =>
  withClient(async () => data, async client => {
    await client.sync();
    const search = args => callTool(client, 'search_vinnova_projects', args);

    const byOrg = await search({ organization: 'malmö' });
    assert.equal(byOrg.totalMatches, 2);
    assert.equal(byOrg.totalFunding, 400);
    assert.equal(byOrg.projects[0].diarienummer, '2024-00002');

    assert.equal((await search({ keyword: 'hållbar' })).totalMatches, 1);
    assert.equal((await search({ startDate: '2023-01-01', endDate: '2023-12-31' })).totalMatches, 1);
    assert.equal((await search({ minAmount: 200 })).totalMatches, 1);
  }));

test('summor räknas på alla träffar, inte bara de visade', () =>
  withClient(async () => data, async client => {
    await client.sync();
    const result = await callTool(client, 'get_organization_projects', { organizationName: 'malmö', limit: 1 });
    assert.equal(result.projects.length, 1);
    assert.equal(result.totalFunding, 400);
    assert.deepEqual(result.matchedNames.sort(), ['MALMÖ STAD', 'Malmö stad'].sort());

    const stats = await callTool(client, 'get_vinnova_statistics', {});
    assert.equal(stats.topCoordinators[0].count, 2);
    assert.deepEqual(stats.projectsByStartYear.map(y => y.year), [2022, 2023, 2024]);
  }));

test('kopian sparas på disk och kan läsas av en ny process', () =>
  withClient(async () => data, async (client, dir) => {
    await client.sync();
    const offline = new VinnovaClient(dir, async () => { throw new Error('offline'); });
    assert.equal((await offline.getProjects()).projects.length, 3);
    assert.equal((await offline.getProject('2023-00001')).Diarienummer, '2023-00001');
  }));

test('utan kopia får anroparen besked direkt i stället för att vänta', () =>
  withClient(() => new Promise(() => {}), async client => {
    await assert.rejects(client.getProjects(), /hämtas för första gången/);
  }));

test('andra synkningen hämtar bara ändringar och slår ihop dem', () => {
  const asked = [];
  return withClient(async path => (asked.push(path), data), async client => {
    await client.sync();
    await client.sync();
    assert.equal(asked[0], '2001-01-01');
    assert.notEqual(asked[1], '2001-01-01');
    assert.equal((await client.getProjects()).projects.length, 3);
  });
});

test('ändrade poster ersätter gamla', () => {
  const merged = mergeProjects(data, [project('2023-00001', { BeviljatBidrag: 999 })]);
  assert.equal(merged.length, 3);
  assert.equal(merged[0].BeviljatBidrag, 999);
});

test('felaktiga argument avvisas', () =>
  withClient(async () => data, async client => {
    await assert.rejects(callTool(client, 'search_vinnova_projects', { kommun: 'Lund' }), /Okänt argument/);
    await assert.rejects(callTool(client, 'search_vinnova_projects', { startDate: '2023' }), /ÅÅÅÅ-MM-DD/);
    await assert.rejects(callTool(client, 'get_vinnova_project', { projectId: '../program/x' }), /Ogiltigt/);
  }));

test('beskrivningen kommer från målet, inte från Projektreferat', () =>
  withClient(async () => [project('2023-00001', { Projektreferat: 'planerat', MalSvenska: '<p>Målet</p>' })], async client => {
    await client.sync();
    const [hit] = (await callTool(client, 'search_vinnova_projects', {})).projects;
    assert.equal(hit.beskrivning, 'Målet');
    assert.equal(hit.textstatus, 'planerat');
    assert.equal((await callTool(client, 'search_vinnova_projects', { keyword: 'planerat' })).totalMatches, 0);
  }));

test('HTML och entiteter städas bort', () => {
  assert.equal(stripHtml('<p>M&aring;l &amp; medel&#46;</p>'), 'Mål & medel.');
});
