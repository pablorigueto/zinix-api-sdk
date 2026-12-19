/** Wire types follow the public /v1 contract, not private Drupal/provider routes. */
export type VehicleType = 'car' | 'motorcycle';
export type SimulationStatus = 'queued' | 'processing' | 'completed' | 'partial' | 'failed' | 'expired';
export type BankStatus = 'queued' | 'pending' | 'processing' | 'completed' | 'rejected' | 'unavailable' | 'failed' | 'timed_out';
export interface LegalEntity {
  id: string; legal_name: string; trade_name: string | null; cnpj_masked: string;
  is_primary: boolean; status: 'active' | 'inactive';
}
export interface Bank { code: string; name: string; status: string; enabled_for_simulation: boolean }
export interface BankConfigurationField {
  key: string; label: string; type: string; placeholder: string; sensitive: boolean; optional: boolean;
  commercial?: boolean; options?: { value: string; label: string }[];
}
export interface BankConfigurationSchema { code: string; name: string; fields: BankConfigurationField[] }
export interface LegalEntityAddress {
  postal_code?: string; street?: string; number?: string; complement?: string;
  district?: string; city?: string; state?: string; manager?: string;
}
export interface LegalEntityCreate {
  cnpj: string; legal_name: string; trade_name?: string; state_registration?: string;
  email?: string; phone?: string; address?: LegalEntityAddress | null; is_primary?: boolean;
}
export interface LegalEntityUpdate extends Omit<Partial<LegalEntityCreate>, 'cnpj'> { status?: 'active' | 'inactive' }
export interface BankSettingsInput {
  requested?: boolean; configuration?: Record<string, string | boolean>; secrets?: Record<string, string>;
  clear_secret_fields?: string[]; clear_configuration_fields?: string[];
}
export interface BankSettings extends Bank {
  id: string; environment: 'live' | 'sandbox'; requested: boolean;
  configuration: Record<string, string>; has_secret: boolean;
  configured_secret_fields: string[]; updated_at: string;
}
export interface LegalEntityDetails extends Omit<LegalEntityCreate, 'trade_name' | 'state_registration' | 'email' | 'phone'> {
  id: string; status: 'active' | 'inactive'; is_primary: boolean;
  trade_name: string | null; state_registration: string | null; email: string | null; phone: string | null;
  address: LegalEntityAddress | null;
  activation: { status: string; store_registered: boolean; banks_activated: boolean };
  banks: BankSettings[];
}
export interface BankCatalogQuery { legal_entity_id?: string }
export interface AvailableBank {
  code: string; name: string;
  /** Connection fields are present when legal_entity_id is supplied. */
  configured?: boolean; status?: 'not_configured' | 'pending' | 'validating' | 'active' | 'error' | 'disabled';
  enabled_for_simulation?: boolean;
}
export interface BankHealth extends Bank {
  health: 'unknown' | 'available' | 'credential_error' | 'unavailable' | 'error';
  credential_status: 'unknown' | 'valid' | 'invalid'; message: string | null;
  last_result_status: BankStatus | null; last_observed_at: string | null; simulation_id: string | null;
}
export interface SimulationListQuery {
  legal_entity_id?: string; status?: SimulationStatus; from?: string; to?: string;
  limit?: number; cursor?: string;
}
export interface SimulationSummary {
  id: string; legal_entity_id: string; status: SimulationStatus;
  created_at: string; updated_at: string; status_url: string;
}
export interface SimulationPage {
  data: SimulationSummary[];
  pagination: { limit: number; has_more: boolean; next_cursor: string | null };
  request_id: string;
}
export interface CatalogItem { code: string; name: string }
export interface BrandQuery { legal_entity_id: string; type: VehicleType }
export interface ModelQuery extends BrandQuery { brand_code: string }
export interface VersionQuery extends ModelQuery { model_code: string; manufacture_year: number; model_year: number }
export interface Applicant {
  document: string; gender: 'male' | 'female'; name: string; birth_date: string;
  email: string; phone: string; state: string; city: string; has_driver_license: boolean;
}
export interface Vehicle {
  type: VehicleType; brand_code: string; brand_name: string; model_code: string; model_name: string;
  /** Exact code selected from vehicles.versions() / GET /v1/vehicles/versions; not model_code or stock ID. */
  version_code: string;
  /** name from the same selected catalog item as version_code. */
  version_name: string;
  manufacture_year: number; model_year: number; zero_km: boolean;
}
export interface Terms { asset_value_cents: number; down_payment_cents: number; installments: number[] }
export interface SimulationRequest { legal_entity_id: string; applicant: Applicant; vehicle: Vehicle; terms: Terms }
export interface Billing {
  mode: 'prepaid' | 'unlimited'; balance: number | null; can_submit: boolean; can_submit_new_cpf: boolean;
  current_period: string; monthly_quota: number | null; monthly_topup_credits: number;
  monthly_unique_cpfs_used: number; monthly_quota_remaining: number | null; carried_over_credits?: number;
  unit: 'unique_cpf_month'; timezone: string;
}
export interface BillingCharge {
  debited: boolean; units: 0 | 1; period: string; unit: 'unique_cpf_month';
  reason: 'new_cpf_this_month' | 'cpf_already_counted' | 'unlimited' | 'idempotent_replay' | 'not_debited';
  balance_after: number | null;
}
export interface SimulationAccepted {
  id: string;
  /** Idempotent replays can return a terminal status as well. */
  status: SimulationStatus;
  status_url: string; retry_after_ms: number; request_id: string; idempotent_replay: boolean;
  billing: Billing; billing_charge: BillingCharge;
}
export interface Condition {
  installments: number; installment_value_cents: number;
  /** Monthly interest in percent (% per month): 1.79 = 1.79% p.m.; divide by 100 for decimal calculations (0.0179). Not annual interest or CET. */
  monthly_rate: number;
  monthly_rate_estimated?: boolean; down_payment_cents?: number | null;
  financed_amount_cents?: number | null; condition_id?: string;
  /** Only returned when include: 'financial_details' is explicitly requested. */
  financial_details?: FinancialDetails;
}
export interface FinancialDetails {
  /** Bank-provided annual interest and CET in percent, not decimal fractions. Never estimated by the SDK. */
  interest_annually: number | null;
  cet_monthly: number | null;
  cet_annually: number | null;
  /** Bank return level/reference; do not interpret this identifier as a percentage. */
  credit_condition_return: string | null;
  credit_condition_return_percentage: number | null;
  /** Inclusion indicator only, not the insurance premium or a breakdown of fees. */
  include_financial_protection_insurance: boolean | null;
}
export interface BankIssue {
  /** customer_phone_incomplete identifies applicant.phone requiring a complete cellphone. */
  code: string; message: string; status: 'rejected' | 'failed' | 'unavailable' | 'timed_out';
  installments: number; down_payment_cents: number | null;
}
export interface SimulationError {
  code: string; message: string; stage: string; provider_status: number | null; retryable: boolean;
  details: Array<{ field: string; code: string; message: string }>;
}
export interface BankResult { bank: string; status: BankStatus; conditions: Condition[]; issues?: BankIssue[]; error?: SimulationError }
export interface Simulation {
  id: string; legal_entity_id: string; status: SimulationStatus;
  progress: { expected_banks: number; finished_banks: number; pending_banks: number };
  results: BankResult[]; error?: SimulationError; status_url: string; retry_after_ms: number | null;
  created_at: string; updated_at: string; request_id: string;
}
export interface UsageQuery { from?: string; to?: string }
export interface UsageCounts { unique_cpfs: number; consultations: number; repeat_consultations: number }
export interface CpfUsage extends UsageCounts {
  period: { from: string; to: string; days: number; timezone: string };
  active_days: number; first_consultation?: number | null; last_consultation?: number | null;
  coverage: { from: string | null; to: string | null };
  by_day: Array<UsageCounts & { date: string }>;
  by_legal_entity: Array<UsageCounts & { legal_entity_id: string; name: string; cnpj_masked: string }>;
  by_source: Array<{ source: 'api' | 'portal'; unique_cpfs: number; consultations: number }>;
}
export interface Usage {
  period_days: number; requests: number; simulations: number; errors: number; last_request: number | null;
  monthly_quota: number; billing: Billing; cpf_usage: CpfUsage;
}
export interface ResponseMeta {
  status: number; requestId?: string; retryAfterMs?: number; etag?: string;
  rateLimit: { limit?: number; remaining?: number; reset?: number };
}
export interface ZinixResponse<T> { data: T; meta: ResponseMeta }
export interface RequestOptions { signal?: AbortSignal; timeoutMs?: number }
export interface SimulationGetOptions extends RequestOptions { include?: 'financial_details' }
export interface CreateOptions extends RequestOptions { idempotencyKey: string }
export interface PollOptions extends SimulationGetOptions {
  signal?: AbortSignal;
  /** 1..180000 ms per wait call. A client timeout preserves the server operation and UUID. */
  timeoutMs?: number;
  /** At least 20000 ms. Retry-After can increase this. */
  intervalMs?: number;
  onUpdate?: (response: ZinixResponse<Simulation>) => void | Promise<void>;
}
export interface ZinixOptions {
  apiKey: string;
  /** Includes /v1. HTTPS required except for explicit loopback development. */
  baseUrl?: string;
  timeoutMs?: number;
  /** Injection point for tests/server fetch implementations. Redirects must not be followed. */
  fetch?: typeof globalThis.fetch;
}
