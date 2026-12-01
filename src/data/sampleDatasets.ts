import type { DataRow, Dataset } from '../types/pipeline';

function generateOrdersDataset(): Dataset {
  const regions = ['North America', 'Europe', 'Asia Pacific', 'Latin America'];
  const categories = ['Compute', 'Storage', 'Networking', 'Security', 'Analytics'];
  const products: Record<string, { name: string; price: number }[]> = {
    Compute: [
      { name: 'Dedicated Cluster X4', price: 420 },
      { name: 'GPU Worker Node', price: 890 },
      { name: 'Edge Runtime Pack', price: 165 },
    ],
    Storage: [
      { name: 'NVMe Vault 10TB', price: 310 },
      { name: 'Cold Archive Tier', price: 95 },
      { name: 'Replication Snapshot', price: 140 },
    ],
    Networking: [
      { name: 'Anycast Gateway', price: 240 },
      { name: 'Private Mesh Link', price: 520 },
    ],
    Security: [
      { name: 'Zero-Trust Enclave', price: 610 },
      { name: 'HSM Key Vault', price: 350 },
    ],
    Analytics: [
      { name: 'Columnar Query Engine', price: 480 },
      { name: 'Stream Ingestor', price: 275 },
    ],
  };
  const customers = [
    'Northwind Logistics',
    'Meridian Health',
    'Kestrel Robotics',
    'Solstice Energy',
    'Boreal Financial',
    'Harborline Freight',
    'Vanguard Biotech',
    'Crestview Media',
    'Cobalt Manufacturing',
    'Alder Retail Group',
    'Helios Aerospace',
    'Clearwater Labs',
  ];
  const statuses = ['Completed', 'Completed', 'Completed', 'Completed', 'Pending', 'Cancelled'];

  const rows: DataRow[] = [];
  for (let i = 0; i < 120; i++) {
    const region = regions[(i * 3 + 1) % regions.length];
    const category = categories[(i * 7 + 2) % categories.length];
    const prodList = products[category];
    const product = prodList[(i * 5) % prodList.length];
    const customer = customers[(i * 11 + 3) % customers.length];
    const status = statuses[(i * 13 + 1) % statuses.length];
    const quantity = ((i * 3) % 8) + 1;
    const discountPct = i % 5 === 0 ? 15 : i % 3 === 0 ? 10 : 0;
    const unitPrice = product.price;
    const revenue = Math.round(quantity * unitPrice * (1 - discountPct / 100) * 100) / 100;
    const day = ((i % 28) + 1).toString().padStart(2, '0');
    const month = (((Math.floor(i / 28) + 8) % 12) + 1).toString().padStart(2, '0');

    rows.push({
      order_id: `ORD-${10401 + i}`,
      order_date: `2026-${month}-${day}`,
      customer,
      region,
      category,
      product: product.name,
      quantity,
      unit_price: unitPrice,
      discount_pct: discountPct,
      revenue,
      status,
    });
  }

  return {
    id: 'orders',
    name: 'Enterprise Cloud Orders',
    description: '120 B2B infrastructure orders across global regions and product lines',
    sourceFormat: 'csv',
    columns: [
      { name: 'order_id', type: 'string' },
      { name: 'order_date', type: 'date' },
      { name: 'customer', type: 'string' },
      { name: 'region', type: 'string' },
      { name: 'category', type: 'string' },
      { name: 'product', type: 'string' },
      { name: 'quantity', type: 'number' },
      { name: 'unit_price', type: 'number' },
      { name: 'discount_pct', type: 'number' },
      { name: 'revenue', type: 'number' },
      { name: 'status', type: 'string' },
    ],
    rows,
  };
}

function generateTelemetryDataset(): Dataset {
  const services = ['api-gateway', 'auth-verifier', 'billing-worker', 'query-planner', 'ingest-edge'];
  const regions = ['us-east-1', 'eu-west-1', 'ap-northeast-1'];
  const endpoints = ['/v1/query', '/v1/export', '/v1/auth/token', '/v1/pipeline/run', '/v1/health'];
  const levels = ['INFO', 'INFO', 'INFO', 'WARN', 'ERROR'];

  const rows: DataRow[] = [];
  for (let i = 0; i < 96; i++) {
    const service = services[(i * 3) % services.length];
    const region = regions[(i * 5 + 1) % regions.length];
    const endpoint = endpoints[(i * 7) % endpoints.length];
    const level = levels[(i * 11 + 2) % levels.length];
    const statusCode = level === 'ERROR' ? (i % 2 === 0 ? 502 : 500) : level === 'WARN' ? 429 : 200;
    const baseLatency = service === 'query-planner' ? 145 : service === 'ingest-edge' ? 32 : 68;
    const latencyMs = baseLatency + ((i * 19) % 180) + (level === 'ERROR' ? 220 : 0);
    const bytesOut = 1240 + ((i * 431) % 48000);
    const hour = (Math.floor(i / 4) % 24).toString().padStart(2, '0');
    const min = ((i * 15) % 60).toString().padStart(2, '0');

    rows.push({
      trace_id: `tr_${(800100 + i * 17).toString(16)}`,
      timestamp: `2026-11-30T${hour}:${min}:00Z`,
      service,
      region,
      endpoint,
      level,
      status_code: statusCode,
      latency_ms: latencyMs,
      bytes_out: bytesOut,
      cache_hit: i % 3 !== 0,
    });
  }

  return {
    id: 'telemetry',
    name: 'Service Request Logs',
    description: '96 microservice request traces with latency, status codes, and payload size',
    sourceFormat: 'ndjson',
    columns: [
      { name: 'trace_id', type: 'string' },
      { name: 'timestamp', type: 'date' },
      { name: 'service', type: 'string' },
      { name: 'region', type: 'string' },
      { name: 'endpoint', type: 'string' },
      { name: 'level', type: 'string' },
      { name: 'status_code', type: 'number' },
      { name: 'latency_ms', type: 'number' },
      { name: 'bytes_out', type: 'number' },
      { name: 'cache_hit', type: 'boolean' },
    ],
    rows,
  };
}

function generateSaasDataset(): Dataset {
  const companies = [
    'Acme Photonics',
    'Lumen Transit',
    'Quarry Systems',
    'Strata Marine',
    'Trellis Bio',
    'Cascade Robotics',
    'Redwood Grid',
    'Beacon Health',
    'Atlas Freight',
    'Monarch Cloud',
    'Pinnacle Materials',
    'Vertex Audio',
    'Horizon Solar',
    'Kiteworks AI',
  ];
  const plans = ['Starter', 'Growth', 'Scale', 'Enterprise'];
  const countries = ['United States', 'Germany', 'United Kingdom', 'Canada', 'Japan', 'France'];
  const cycles = ['Annual', 'Monthly'];
  const risks = ['Low', 'Low', 'Medium', 'High'];

  const rows: DataRow[] = [];
  for (let i = 0; i < 84; i++) {
    const company = `${companies[i % companies.length]} ${Math.floor(i / companies.length) + 1}`;
    const plan = plans[(i * 3 + 1) % plans.length];
    const seats =
      plan === 'Enterprise'
        ? 45 + (i % 60)
        : plan === 'Scale'
          ? 18 + (i % 25)
          : plan === 'Growth'
            ? 6 + (i % 12)
            : 2 + (i % 4);
    const rate =
      plan === 'Enterprise' ? 110 : plan === 'Scale' ? 75 : plan === 'Growth' ? 45 : 25;
    const mrrUsd = seats * rate;
    const country = countries[(i * 5) % countries.length];
    const billingCycle = cycles[i % 3 === 0 ? 1 : 0];
    const churnRisk = risks[(i * 7 + 1) % risks.length];

    rows.push({
      account_id: `ACC-${3010 + i}`,
      company,
      plan,
      seats,
      mrr_usd: mrrUsd,
      country,
      billing_cycle: billingCycle,
      churn_risk: churnRisk,
      active: i % 11 !== 0,
    });
  }

  return {
    id: 'saas',
    name: 'SaaS Subscription Ledger',
    description: '84 recurring customer accounts with seat counts, MRR, and renewal risk',
    sourceFormat: 'json',
    columns: [
      { name: 'account_id', type: 'string' },
      { name: 'company', type: 'string' },
      { name: 'plan', type: 'string' },
      { name: 'seats', type: 'number' },
      { name: 'mrr_usd', type: 'number' },
      { name: 'country', type: 'string' },
      { name: 'billing_cycle', type: 'string' },
      { name: 'churn_risk', type: 'string' },
      { name: 'active', type: 'boolean' },
    ],
    rows,
  };
}

export const BUILTIN_DATASETS: Dataset[] = [
  generateOrdersDataset(),
  generateTelemetryDataset(),
  generateSaasDataset(),
];
