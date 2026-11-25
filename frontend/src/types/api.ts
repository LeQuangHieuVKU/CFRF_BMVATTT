export interface ApiErrorPayload {
  timestamp: string;
  status: number;
  error: string;
  reasonCode: string;
  message: string;
  path: string;
  correlationId: string;
}

export interface UserDto {
  id: number;
  username: string;
  role: 'USER' | 'ADMIN' | string;
}

export interface CookiePolicyDto {
  cookieName: string;
  configuredSameSite: string;
  httpOnly: boolean;
  secureFlagActive: boolean;
  path: string;
  sessionActive: boolean;
  maxInactiveIntervalSeconds: number;
}

export interface LoginResponse {
  user: UserDto;
  cookiePolicy: CookiePolicyDto;
}

export interface RegisterResponse {
  user: UserDto;
  starterAccount: {
    id: number;
    accountNumber: string;
    balance: number;
    currency: string;
  };
}

export interface CsrfTokenResponse {
  token: string;
  headerName: string;
  parameterName: string;
}

export interface AccountDto {
  id: number;
  accountNumber: string;
  balance: number;
  currency: string;
  status: string;
}

export interface DirectoryEntryDto {
  accountNumber: string;
  ownerUsername: string;
}

export interface TransactionDto {
  id: number;
  fromAccountNumber: string;
  toAccountNumber: string;
  amount: number;
  status: string;
  initiatedVia: string;
  note: string | null;
  securityEventId: number | null;
  createdAt: string;
}

export interface TransferReceiptDto {
  transactionId: number;
  fromAccountNumber: string;
  toAccountNumber: string;
  amount: number;
  fromBalanceAfter: number;
  securityEventId: number | null;
}

export interface MechanismSpec {
  id: string;
  name: string;
  classification: string;
  enforcementLayer: string;
  endpoint: string;
  summary: string;
  limitations: string;
}

export interface LabTokenResponse {
  token: string;
  cookieName: string;
  headerName: string;
  classification: string;
}

export interface LabTransferResponse {
  executed: boolean;
  mode: string;
  transactionId: number;
  fromBalanceAfter: number;
  securityEventId: number;
}

export interface SecurityEventDto {
  id: number;
  correlationId: string;
  occurredAt: string;
  httpMethod: string;
  requestPath: string;
  chainName: string;
  protectionMode: string;
  originHeader: string | null;
  refererHeader: string | null;
  secFetchSite: string | null;
  secFetchMode: string | null;
  secFetchDest: string | null;
  contentType: string | null;
  sessionCookiePresent: boolean;
  authenticatedPrincipalPresent: boolean;
  csrfCookiePresent: boolean;
  csrfTokenSubmitted: boolean;
  csrfTokenTransport: string;
  configuredSamesiteMode: string;
  httpStatus: number;
  decision: string;
  reasonCode: string;
  latencyMs: number;
}

export type AttackVector =
  | 'form-post'
  | 'get-nav'
  | 'fetch-simple'
  | 'fetch-preflight';

export interface CreateSimulationRequest {
  victimAccountNumber: string;
  targetAccountNumber: string;
  amount: number;
  attackVector: AttackVector | string;
  targetMode: string;
}

export interface SimulationDto {
  id: number;
  initiatedBy: string;
  victimAccountNumber: string;
  targetAccountNumber: string;
  attackVector: string;
  targetMode: string;
  amount: number;
  victimBalanceBefore: number;
  victimBalanceAfter: number | null;
  verdict: string;
  securityEventId: number | null;
  transactionId: number | null;
  reasonCode: string | null;
  httpStatus: number | null;
  createdAt: string;
}

export interface MonitoringSummaryDto {
  totalRequests: number;
  acceptedRequests: number;
  rejectedRequests: number;
  missingTokenCount: number;
  invalidOrMismatchedTokenCount: number;
  untrustedOriginCount: number;
  byReasonCode: Record<string, number>;
  byProtectionMode: Record<string, number>;
}

export interface ModeComparisonDto {
  mode: string;
  total: number;
  allowed: number;
  rejected: number;
  exploitedSimulations: number;
  blockedSimulations: number;
}

export interface OverviewSection {
  title: string;
  cwe: string;
  owaspReference: string;
  summary: string;
  keyPrinciples: string[];
}

export interface AttackVectorRow {
  vector: string;
  contentType: string;
  triggersPreflight: boolean;
  reachesVulnerableServer: boolean;
  attackerReadsResponse: boolean;
  note: string;
}

export interface CorsVsCsrfSection {
  title: string;
  summary: string;
  vectors: AttackVectorRow[];
}

export interface MissingHeaderRule {
  header: string;
  defaultPolicy: string;
  fallbackPolicy: string;
  securityRationale: string;
}

export interface MissingHeaderPolicySection {
  title: string;
  summary: string;
  rules: MissingHeaderRule[];
}

export interface MechanismGuide {
  id: string;
  name: string;
  classification: string;
  enforcementLayer: string;
  howItWorks: string;
  strengths: string[];
  limitations: string[];
  bypassScenario: string;
  recommendedUsage: string;
}

export interface ResearchTopicsDto {
  overview: OverviewSection;
  corsVsCsrf: CorsVsCsrfSection;
  missingHeaderPolicy: MissingHeaderPolicySection;
  mechanisms: MechanismGuide[];
}

export interface TestCaseWithLatestRunDto {
  testId: string;
  category: string;
  title: string;
  objective: string;
  expectedHttpStatus: number;
  expectedDecision: string;
  latestStatus: string;
  latestActualHttpStatus: number | null;
  latestRunId: number | null;
  latestSecurityEventId: number | null;
  latestExecutedAt: string | null;
  runCount: number;
}

export interface TestRunDto {
  id: number;
  testId: string;
  testTitle: string;
  securityEventId: number | null;
  correlationId: string | null;
  actualHttpStatus: number;
  status: string;
  browserEnvironment: string | null;
  evidenceNotes: string | null;
  executedAt: string;
}

export interface CreateTestRunRequest {
  testId: string;
  securityEventId: number | null;
  actualHttpStatus: number;
  status: 'PASS' | 'FAIL' | 'BLOCKED' | 'SKIPPED';
  browserEnvironment: string;
  evidenceNotes: string;
}

export type SameSiteMode = 'STRICT' | 'LAX' | 'NONE';

export interface AdminSettingsDto {
  sameSiteMode: SameSiteMode;
  allowMissingReferer: boolean;
  fetchMetadataFallbackToOrigin: boolean;
  vulnerableEnabled: boolean;
}

export interface UpdateAdminSettingsRequest {
  sameSiteMode: SameSiteMode;
  allowMissingReferer: boolean;
  fetchMetadataFallbackToOrigin: boolean;
}

export interface ResetDemoResponse {
  reset: boolean;
  accountsReset: number;
  balances: Record<string, number>;
}
