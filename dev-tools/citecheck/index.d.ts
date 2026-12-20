export interface Source {
  id: string;
  revision: string;
  text: string;
}

export interface Citation {
  sourceId: string;
  revision: string;
  quote: string;
  /** Optional zero-based UTF-16 starting code-unit offset. */
  offset?: number;
}

export type CitationIssue =
  | 'invalid-citation' | 'invalid-source-id' | 'invalid-revision'
  | 'source-not-found' | 'stale-revision' | 'invalid-quote'
  | 'invalid-offset' | 'offset-mismatch' | 'quote-not-found' | 'ambiguous-quote';

export type CitationResult =
  | { index: number; status: 'verified'; start: number; end: number }
  | { index: number; status: CitationIssue };

export type ReportError =
  | 'invalid-sources' | 'invalid-citations' | 'empty-citations'
  | 'too-many-sources' | 'too-many-citations' | 'invalid-source'
  | 'duplicate-source-id' | 'total-source-text-limit';

export type VerificationReport =
  | { ok: boolean; results: CitationResult[]; error?: never; sourceIndex?: never }
  | { ok: false; error: ReportError; sourceIndex?: number; results: [] };

/** Inputs are validated at runtime. Pass plain JSON-compatible structured data. */
export function verifyCitations(sources: unknown, citations: unknown): VerificationReport;
