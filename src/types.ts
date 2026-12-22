/** En post så som https://data.vinnova.se/api/projekt/ levererar den. */
export interface ApiProject {
  Diarienummer: string;
  'Ärenderubrik'?: string | null;
  'ÄrenderubrikEngelska'?: string | null;
  DiarienummerAnsokningsomgang?: string | null;
  DiarienummerUtlysning?: string | null;
  DiarienummerProgram?: string | null;
  MalSvenska?: string | null;
  ResultatSvenska?: string | null;
  ImplementationSvenska?: string | null;
  MalEngelska?: string | null;
  ResultatEngelska?: string | null;
  ImplementationEngelska?: string | null;
  Projektreferat?: string | null;
  BeviljatBidrag?: number | null;
  ProjektStart?: string | null;
  ProjektSlut?: string | null;
  KoordinatorOrg?: string | null;
  KoordinatorArb?: string | null;
  LankLista?: Array<{ Beskrivning?: string; URL?: string }> | null;
  Status?: string | null;
}

export interface ProjectFilter {
  organization?: string;
  keyword?: string;
  /** Tidigaste projektstart, ÅÅÅÅ-MM-DD */
  startDate?: string;
  /** Senaste projektstart, ÅÅÅÅ-MM-DD */
  endDate?: string;
  minAmount?: number;
  maxAmount?: number;
}
