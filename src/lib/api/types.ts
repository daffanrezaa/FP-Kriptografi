// Wire types shared by route handlers (src/app/api) and the typed client. Points/scalars are lowercase hex,
// tokens are base64url. No bigint here: everything is JSON-safe.

export type ApiErrorCode =
  | 'BAD_REQUEST' | 'UNAUTHENTICATED' | 'INVALID_CREDENTIALS' | 'FORBIDDEN' | 'SESSION_NOT_OWNED' | 'INVALID_SIGNATURE'
  | 'PERIOD_NOT_FOUND' | 'SESSION_NOT_FOUND' | 'ALREADY_ISSUED' | 'SESSION_BUSY' | 'SESSION_CLOSED' | 'TOKEN_SPENT'
  | 'SESSION_EXPIRED' | 'INVALID_SCALAR' | 'INVALID_POINT' | 'INVALID_TOKEN_ENCODING' | 'INVALID_EVALUATION'
  | 'WRONG_PERIOD_KIND' | 'INTERNAL';

export interface ApiErrorBody { error: { code: ApiErrorCode; message: string } }

export type CurveName = 'toy' | 'p256';
export type Scores = [number, number, number, number, number];

export interface UserDto { username: string; name: string; role: 'mahasiswa' | 'panitia' }
export interface LoginRes { user: UserDto }
export interface MeRes { user: UserDto; enrollments: { periodId: number; offeringId: number }[] }

export interface OfferingDto { id: number; course: string; lecturer: string; classCode: string }
export interface PeriodDto {
  id: number; code: string; label: string; kind: 'real' | 'lab'; curve: CurveName; X: string; serialize: boolean;
  offerings: OfferingDto[];
}
export interface PeriodsRes { periods: PeriodDto[] }

export interface SessionRes { sessionId: string; curve: CurveName; R: string; expiresAt: number }
export interface SignRes { s: string }

export interface EvaluationItemDto { offeringId: number; scores: Scores; comment?: string }
export interface SubmitEvaluationReq { periodId: number; token: string; items: EvaluationItemDto[] }
export interface SubmitEvaluationRes { evaluationId: string; nullifier: string; receivedOn: string }

export interface SummaryDto {
  issued: number; pending: number; openSessions: number; evaluations: number; nullifiers: number;
  aggregates: { offeringId: number; course: string; lecturer: string; count: number; avg: Scores }[];
}
// Server's view of issuance: knows the NRP, never sees the final token.
export interface IssuanceRowDto {
  sessionId: string; nrp: string; name: string; status: 'open' | 'signed' | 'expired';
  R: string; c: string | null; s: string | null; openedAt: number; signedAt: number | null;
}
// Anonymous view: no NRP, no name, no precise time.
export interface EvaluationRowDto {
  id: string; receivedOn: string; token: string;
  items: { offeringId: number; scores: Scores; comment: string | null }[];
}
export interface NullifierRowDto { nullifier: string; spentOn: string }

export interface LabConfigDto { periodId: number; X: string; serialize: boolean; openSessions: number; signedCount: number }
