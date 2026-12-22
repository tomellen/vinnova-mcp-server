import axios from 'axios';
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { ApiProject } from './types.js';

const BASE_URL = 'https://data.vinnova.se/api/projekt';
const FIRST_DATE = '2001-01-01';

const DAY = 24 * 60 * 60 * 1000;
/** Så gammal får kopian bli innan ändringar hämtas. */
const REFRESH_AFTER = DAY;
/** Så ofta hämtas allt på nytt, så att borttagna poster försvinner. */
const FULL_SYNC_AFTER = 30 * DAY;
/** Hela datamängden tog drygt tre minuter att hämta i december 2026. */
const FULL_TIMEOUT = 10 * 60 * 1000;
const SINGLE_TIMEOUT = 30 * 1000;

interface CacheFile {
  syncedAt: number;
  fullSyncAt: number;
  projects: ApiProject[];
}

export class SyncInProgressError extends Error {
  constructor(lastError?: string) {
    super(
      'Vinnovas projektdata hämtas för första gången. Det tar oftast 3–5 minuter. Försök igen om en stund.' +
        (lastError ? ` Förra försöket misslyckades: ${lastError}` : '')
    );
  }
}

/** Kastar fel om svaret inte ser ut som förväntat, hellre än att tyst ge noll träffar. */
function assertProjects(data: unknown): ApiProject[] {
  const ok =
    Array.isArray(data) &&
    data.every(p => typeof p?.Diarienummer === 'string') &&
    (data.length === 0 || ('Ärenderubrik' in data[0] && 'KoordinatorOrg' in data[0]));
  if (!ok) {
    throw new Error('Oväntat svar från Vinnovas API. Formatet kan ha ändrats.');
  }
  return data as ApiProject[];
}

async function fetchFromApi(path: string, timeout: number): Promise<ApiProject[]> {
  try {
    const response = await axios.get(`${BASE_URL}/${path}`, {
      timeout,
      maxContentLength: 500 * 1024 * 1024,
    });
    return assertProjects(response.data);
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(`Kunde inte hämta data från Vinnova: ${error.message}`);
    }
    throw error;
  }
}

export function mergeProjects(old: ApiProject[], changed: ApiProject[]): ApiProject[] {
  const byId = new Map(old.map(p => [p.Diarienummer, p]));
  for (const project of changed) byId.set(project.Diarienummer, project);
  return [...byId.values()];
}

export class VinnovaClient {
  private cache?: CacheFile;
  private syncing?: Promise<void>;
  private lastError?: string;
  private readonly cacheDir: string;

  constructor(
    cacheDir = process.env.VINNOVA_CACHE_DIR ?? join(homedir(), '.cache', 'vinnova-mcp'),
    private readonly fetcher = fetchFromApi
  ) {
    this.cacheDir = cacheDir;
  }

  private get cachePath(): string {
    return join(this.cacheDir, 'projekt.json');
  }

  private async load(): Promise<void> {
    if (this.cache) return;
    try {
      const parsed = JSON.parse(await readFile(this.cachePath, 'utf8')) as CacheFile;
      assertProjects(parsed.projects);
      this.cache = parsed;
    } catch {
      // Saknad eller trasig fil: hämtas på nytt.
    }
  }

  private async save(cache: CacheFile): Promise<void> {
    await mkdir(this.cacheDir, { recursive: true });
    const tmp = `${this.cachePath}.${process.pid}.tmp`;
    await writeFile(tmp, JSON.stringify(cache));
    await rename(tmp, this.cachePath);
  }

  /** Hämtar allt, eller bara ändringarna sedan förra gången. */
  sync(forceFull = false): Promise<void> {
    this.syncing ??= this.runSync(forceFull)
      .then(() => {
        this.lastError = undefined;
      })
      .catch(error => {
        this.lastError = error instanceof Error ? error.message : String(error);
        throw error;
      })
      .finally(() => {
        this.syncing = undefined;
      });
    return this.syncing;
  }

  private async runSync(forceFull: boolean): Promise<void> {
    await this.load();
    const startedAt = Date.now();
    const full = forceFull || !this.cache || startedAt - this.cache.fullSyncAt > FULL_SYNC_AFTER;

    // API:ets datum betyder "ändrad från och med". En dags överlapp täcker tidszoner.
    const since = full ? FIRST_DATE : new Date(this.cache!.syncedAt - DAY).toISOString().slice(0, 10);
    const fetched = await this.fetcher(since, FULL_TIMEOUT);
    if (full && fetched.length === 0) {
      throw new Error('Vinnovas API gav ett tomt svar. Den gamla kopian behålls.');
    }

    this.cache = {
      syncedAt: startedAt,
      fullSyncAt: full ? startedAt : this.cache!.fullSyncAt,
      projects: full ? fetched : mergeProjects(this.cache!.projects, fetched),
    };
    await this.save(this.cache);
  }

  private syncInBackground(): void {
    this.sync().catch(error => console.error('Synkning misslyckades:', error.message));
  }

  /** Startar en hämtning vid behov utan att vänta på den. */
  async warmUp(): Promise<void> {
    await this.load();
    if (!this.cache || Date.now() - this.cache.syncedAt > REFRESH_AFTER) {
      this.syncInBackground();
    }
  }

  /** Alla projekt ur den lokala kopian. Väntar aldrig på nätet. */
  async getProjects(): Promise<{ projects: ApiProject[]; updated: string }> {
    await this.warmUp();
    if (!this.cache) throw new SyncInProgressError(this.lastError);
    return {
      projects: this.cache.projects,
      updated: new Date(this.cache.syncedAt).toISOString(),
    };
  }

  /** Ett projekt direkt från API:et, med den lokala kopian som reserv. */
  async getProject(diarienummer: string): Promise<ApiProject | null> {
    if (!/^\d{4}-\d{5}$/.test(diarienummer)) {
      throw new Error('Ogiltigt diarienummer. Formatet är ÅÅÅÅ-NNNNN, till exempel 2010-01996.');
    }
    const find = (list: ApiProject[]) => list.find(p => p.Diarienummer === diarienummer) ?? null;
    try {
      return find(await this.fetcher(diarienummer, SINGLE_TIMEOUT));
    } catch (error) {
      await this.load();
      const cached = this.cache && find(this.cache.projects);
      if (cached) return cached;
      throw error;
    }
  }
}
