import { ApiProject, ProjectFilter } from './types.js';

const ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'",
  aring: 'å', auml: 'ä', ouml: 'ö', Aring: 'Å', Auml: 'Ä', Ouml: 'Ö',
  eacute: 'é', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“',
};

export function stripHtml(value: string | null | undefined): string {
  return (value ?? '')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(#x?[0-9a-f]+|\w+);/gi, (match, entity: string) => {
      if (entity[0] !== '#') return ENTITIES[entity] ?? match;
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code <= 0x10ffff ? String.fromCodePoint(code) : match;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

const lower = (value: string | null | undefined) => (value ?? '').toLocaleLowerCase('sv');
const day = (value: string | null | undefined) => (value ?? '').slice(0, 10);

const searchCache = new WeakMap<ApiProject, string>();

function searchText(p: ApiProject): string {
  let text = searchCache.get(p);
  if (text === undefined) {
    text = lower(
      [
        p['Ärenderubrik'], p['ÄrenderubrikEngelska'],
        p.MalSvenska, p.ResultatSvenska, p.ImplementationSvenska,
        p.MalEngelska, p.ResultatEngelska, p.ImplementationEngelska,
      ].map(stripHtml).join('\n')
    );
    searchCache.set(p, text);
  }
  return text;
}

/** Filtrerar och sorterar med senast startade projekt först. */
export function filterProjects(projects: ApiProject[], filter: ProjectFilter): ApiProject[] {
  const organization = lower(filter.organization);
  const keyword = lower(filter.keyword);
  const { startDate, endDate, minAmount, maxAmount } = filter;

  return projects
    .filter(p => {
      const start = day(p.ProjektStart);
      const amount = p.BeviljatBidrag ?? 0;
      return (
        (!organization || lower(p.KoordinatorOrg).includes(organization)) &&
        (!startDate || (start !== '' && start >= startDate)) &&
        (!endDate || (start !== '' && start <= endDate)) &&
        (minAmount === undefined || amount >= minAmount) &&
        (maxAmount === undefined || amount <= maxAmount) &&
        (!keyword || searchText(p).includes(keyword))
      );
    })
    .sort((a, b) => day(b.ProjektStart).localeCompare(day(a.ProjektStart)));
}

export const totalFunding = (projects: ApiProject[]) =>
  projects.reduce((sum, p) => sum + (p.BeviljatBidrag ?? 0), 0);

/** Kort form för träfflistor. */
export function summarize(p: ApiProject) {
  const description = stripHtml(p.MalSvenska || p.MalEngelska);
  return {
    diarienummer: p.Diarienummer,
    titel: p['Ärenderubrik'] ?? '',
    koordinator: p.KoordinatorOrg ?? '',
    beviljatBidrag: p.BeviljatBidrag ?? 0,
    projektStart: day(p.ProjektStart),
    projektSlut: day(p.ProjektSlut),
    status: p.Status ?? '',
    // "planerat" = texterna skrevs vid projektstart, "genomfört" = vid projektslut.
    textstatus: p.Projektreferat ?? '',
    beskrivning: description.length > 300 ? `${description.slice(0, 300)}…` : description,
  };
}

/** Alla fält, utan HTML. */
export function describe(p: ApiProject) {
  return {
    ...summarize(p),
    titelEngelska: p['ÄrenderubrikEngelska'] ?? '',
    koordinatorEnhet: p.KoordinatorArb ?? '',
    beskrivning: undefined,
    mal: stripHtml(p.MalSvenska),
    resultat: stripHtml(p.ResultatSvenska),
    implementering: stripHtml(p.ImplementationSvenska),
    malEngelska: stripHtml(p.MalEngelska),
    resultatEngelska: stripHtml(p.ResultatEngelska),
    implementeringEngelska: stripHtml(p.ImplementationEngelska),
    lankar: p.LankLista ?? [],
    diarienummerUtlysning: p.DiarienummerUtlysning ?? '',
    diarienummerAnsokningsomgang: p.DiarienummerAnsokningsomgang ?? '',
    diarienummerProgram: p.DiarienummerProgram ?? '',
  };
}

export function statistics(projects: ApiProject[]) {
  const organizations = new Map<string, { name: string; count: number; totalFunding: number }>();
  const years = new Map<string, { year: number; count: number; totalFunding: number }>();

  for (const p of projects) {
    const amount = p.BeviljatBidrag ?? 0;
    const name = p.KoordinatorOrg?.trim();
    if (name) {
      // Samma namn med olika skiftläge räknas ihop.
      const key = lower(name);
      const entry = organizations.get(key) ?? { name, count: 0, totalFunding: 0 };
      entry.count++;
      entry.totalFunding += amount;
      organizations.set(key, entry);
    }
    const year = day(p.ProjektStart).slice(0, 4);
    if (year) {
      const entry = years.get(year) ?? { year: Number(year), count: 0, totalFunding: 0 };
      entry.count++;
      entry.totalFunding += amount;
      years.set(year, entry);
    }
  }

  const total = totalFunding(projects);
  const funded = projects.filter(p => p.BeviljatBidrag).length;

  return {
    totalProjects: projects.length,
    totalFunding: total,
    averageFunding: funded ? Math.round(total / funded) : 0,
    topCoordinators: [...organizations.values()]
      .sort((a, b) => b.totalFunding - a.totalFunding)
      .slice(0, 10),
    projectsByStartYear: [...years.values()].sort((a, b) => a.year - b.year),
  };
}
