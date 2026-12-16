/** Receives signed CRM events in a Node.js 22+ backend. No outbound requests. */
export interface CrmLeadEvent {
  id: string;
  type: 'lead.created';
  version: '1.0';
  environment: 'test' | 'live';
  timestamp: string;
  data: {
    store: { id: string; cnpj: string; name: string };
    lead: {
      id: string; source: string; external_id: string | null; source_created_at: string | null;
      name: string | null; phone: string | null; email: string | null; message: string | null;
      vehicle: { title: string | null; price_cents: number | null; url: string | null };
    };
  };
}

export interface CrmVerification {
  secret: string;
  environment: CrmLeadEvent['environment'];
  storeId: string;
  cnpj: string;
}

export class CrmWebhookError extends Error {
  constructor() {
    super('Evento de CRM inválido ou não autorizado.');
    this.name = 'CrmWebhookError';
  }
}

const encoder = new TextEncoder();
function bytes(value: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9+/]{43}=$/.test(value)) throw new CrmWebhookError();
  const raw = atob(value);
  if (btoa(raw) !== value) throw new CrmWebhookError();
  return Uint8Array.from(raw, c => c.charCodeAt(0));
}
function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Verify the unmodified bytes before JSON parsing. Persist event.id uniquely before returning 2xx. */
export async function verifyCrmWebhook(
  raw: Uint8Array, headers: Pick<Headers,'get'>, expected: CrmVerification,
): Promise<CrmLeadEvent> {
  try {
    const id = headers.get('webhook-id');
    const timestamp = headers.get('webhook-timestamp');
    const signatures = headers.get('webhook-signature');
    if (!id || !/^evt_[a-zA-Z0-9_-]{1,128}$/.test(id) || !timestamp || !/^\d{10}$/.test(timestamp)
      || Math.abs(Math.floor(Date.now()/1000) - Number(timestamp)) > 300 || !signatures || signatures.length > 2048
      || !expected.secret.startsWith('whsec_') || !text(expected.storeId) || !/^\d{14}$/.test(expected.cnpj)
      || !['test','live'].includes(expected.environment)) throw new CrmWebhookError();
    const prefix = encoder.encode(id + '.' + timestamp + '.');
    const signed = new Uint8Array(prefix.length + raw.byteLength);
    signed.set(prefix);
    signed.set(raw, prefix.length);
    const key = await crypto.subtle.importKey('raw', bytes(expected.secret.slice(6)),
      { name:'HMAC', hash:'SHA-256' }, false, ['verify']);
    let ok = false;
    for (const token of signatures.split(/\s+/)) {
      if (token.startsWith('v1,') && await crypto.subtle.verify('HMAC',key,bytes(token.slice(3)),signed)) {
        ok = true;
        break;
      }
    }
    if (!ok) throw new CrmWebhookError();
    const event = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(signed.subarray(prefix.length)));
    const {store,lead} = event.data;
    const vehicle = lead.vehicle;
    if (event.id !== id || event.type !== 'lead.created' || event.version !== '1.0' ||
        !text(event.timestamp) || !Number.isFinite(Date.parse(event.timestamp)) ||
        event.environment !== expected.environment || store.id !== expected.storeId || store.cnpj !== expected.cnpj ||
        !text(store.name) || !text(lead.id) || !text(lead.source) ||
        ![lead.external_id,lead.source_created_at,lead.name,lead.email,lead.message,lead.phone,vehicle.title,vehicle.url]
          .every(v => v === null || typeof v === 'string') ||
        (lead.phone !== null && !/^\+55\d{10,11}$/.test(lead.phone)) ||
        (vehicle.price_cents !== null && (!Number.isSafeInteger(vehicle.price_cents) || vehicle.price_cents < 0))) {
      throw new CrmWebhookError();
    }
    return event;
  } catch {
    throw new CrmWebhookError();
  }
}
