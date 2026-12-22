import { Tool } from '@modelcontextprotocol/sdk/types.js';
import { describe, filterProjects, statistics, summarize, totalFunding } from './query.js';
import { ProjectFilter } from './types.js';
import { VinnovaClient } from './vinnova-client.js';

const COORDINATOR_NOTE =
  'Vinnovas data anger bara koordinatorn för varje projekt, inte övriga deltagare. Kommun, län och organisationsnummer finns inte.';

const organization = {
  type: 'string',
  description: 'Del av koordinatororganisationens namn, t.ex. "Chalmers" eller "Malmö". Stavningen varierar i källan (t.ex. "Malmö stad" och "Malmö kommun").',
};
const startDate = { type: 'string', description: 'Tidigaste projektstart (ÅÅÅÅ-MM-DD)' };
const endDate = { type: 'string', description: 'Senaste projektstart (ÅÅÅÅ-MM-DD)' };
const limit = { type: 'number', description: 'Max antal projekt i svaret (standard 20, högst 100)' };

const filterProperties = {
  organization,
  keyword: { type: 'string', description: 'Sökord i titel, mål, resultat och genomförande (svenska och engelska). Matchar delar av ord, så korta ord som "AI" ger många falska träffar.' },
  startDate,
  endDate,
  minAmount: { type: 'number', description: 'Minsta beviljade bidrag i SEK' },
  maxAmount: { type: 'number', description: 'Största beviljade bidrag i SEK' },
};

function tool(name: string, description: string, properties: Record<string, object>, required: string[] = []): Tool {
  return { name, description, inputSchema: { type: 'object', properties, required, additionalProperties: false } };
}

export const tools: Tool[] = [
  tool(
    'search_vinnova_projects',
    `Sök bland Vinnova-finansierade projekt. Svaret innehåller antal träffar och total summa för alla träffar, samt de senast startade projekten. ${COORDINATOR_NOTE}`,
    { ...filterProperties, limit, offset: { type: 'number', description: 'Antal träffar att hoppa över, för att bläddra' } }
  ),
  tool(
    'get_vinnova_project',
    'Hämta alla uppgifter om ett projekt via dess diarienummer.',
    { projectId: { type: 'string', description: 'Diarienummer, t.ex. 2010-01996' } },
    ['projectId']
  ),
  tool(
    'get_organization_projects',
    `Projekt som en organisation koordinerar, med summor och vilka namnvarianter som matchade. ${COORDINATOR_NOTE}`,
    { organizationName: organization, limit },
    ['organizationName']
  ),
  tool(
    'get_vinnova_statistics',
    `Sammanställning: antal projekt, summor, största koordinatorer och fördelning per startår. Kan avgränsas med samma filter som sökningen. Bidraget gäller hela projektet och räknas på koordinatorn. ${COORDINATOR_NOTE}`,
    filterProperties
  ),
];

/** Okända eller felskrivna argument ger fel i stället för att tyst ignoreras. */
function validate(name: string, args: Record<string, unknown>) {
  const schema = tools.find(t => t.name === name)?.inputSchema;
  if (!schema) throw new Error(`Okänt verktyg: ${name}`);
  const properties = schema.properties as Record<string, { type: string }>;

  for (const [key, value] of Object.entries(args)) {
    if (!Object.hasOwn(properties, key)) {
      throw new Error(`Okänt argument för ${name}: ${key}`);
    }
    if (typeof value !== properties[key].type) {
      throw new Error(`${key} ska vara av typen ${properties[key].type}`);
    }
    if ((key === 'startDate' || key === 'endDate') && !/^\d{4}-\d{2}-\d{2}$/.test(value as string)) {
      throw new Error(`${key} ska anges som ÅÅÅÅ-MM-DD`);
    }
  }
  for (const key of (schema.required ?? []) as string[]) {
    if (!args[key]) throw new Error(`Argumentet ${key} saknas`);
  }
}

const clampLimit = (value: unknown) => Math.min(Math.max(Math.trunc((value as number) ?? 20), 1), 100);

export async function callTool(client: VinnovaClient, name: string, args: Record<string, unknown>) {
  validate(name, args);

  if (name === 'get_vinnova_project') {
    const project = await client.getProject(args.projectId as string);
    if (!project) throw new Error('Projektet hittades inte');
    return describe(project);
  }

  const { projects, updated } = await client.getProjects();
  const filter: ProjectFilter =
    name === 'get_organization_projects' ? { organization: args.organizationName as string } : (args as ProjectFilter);
  const matches = filterProjects(projects, filter);

  if (name === 'get_vinnova_statistics') {
    return { dataUpdated: updated, ...statistics(matches) };
  }

  const offset = Math.max(Math.trunc((args.offset as number) ?? 0), 0);
  const result = {
    dataUpdated: updated,
    totalMatches: matches.length,
    totalFunding: totalFunding(matches),
    projects: matches.slice(offset, offset + clampLimit(args.limit)).map(summarize),
  };

  if (name === 'get_organization_projects') {
    const matchedNames = [...new Set(matches.map(p => p.KoordinatorOrg))].sort();
    return { ...result, matchedNames };
  }
  return result;
}
