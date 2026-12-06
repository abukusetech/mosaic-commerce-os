import { supabase } from "./supabase";
import type { LocalEntry, Product } from "./db";

const apiBase = (import.meta.env.VITE_MOSAIC_PYTHON_API_URL ?? "").trim().replace(/\/+$/, "");

export type PythonFinanceSummary = {
  currency: string;
  gross_sales_minor: number;
  refunds_minor: number;
  net_sales_minor: number;
  sales_subtotal_minor: number;
  sales_discount_minor: number;
  sales_tax_minor: number;
  sales_after_discount_before_tax_minor: number;
  credit_sales_minor: number;
  paid_sales_minor: number;
  customer_receipts_minor: number;
  cash_refunds_minor: number;
  expenses_minor: number;
  supplier_payments_minor: number;
  cash_inflows_minor: number;
  cash_outflows_minor: number;
  operating_cash_flow_minor: number;
  receivable_change_estimate_minor: number;
  transaction_count: number;
};

type FinanceSummaryResponse = PythonFinanceSummary;

type ReplenishmentResponse = {
  plans: Array<{
    product_id: string;
    units_sold: number | string;
    average_daily_demand: number | string;
    suggested_order_quantity: number | string;
  }>;
};

async function postPython<T>(path: string, body: unknown): Promise<T | null> {
  if (!apiBase || !supabase) return null;
  try {
    const { data, error } = await supabase.auth.getSession();
    const accessToken = data.session?.access_token;
    if (error || !accessToken) return null;

    const response = await fetch(apiBase + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + accessToken,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) return null;
    return await response.json() as T;
  } catch {
    // Keep the IndexedDB/TypeScript calculation path available when the API is offline.
    return null;
  }
}

export function calculateFinanceSummaryWithPython(
  entries: LocalEntry[],
  currency: string,
  startDate: string,
  endDate: string,
): Promise<FinanceSummaryResponse | null> {
  return postPython<FinanceSummaryResponse>("/v1/finance/summary", {
    currency,
    start_date: startDate,
    end_date: endDate,
    entries: entries.map((entry) => ({
      kind: entry.kind,
      amount_minor: entry.amountMinor,
      currency: entry.currency,
      occurred_on: entry.createdAt.slice(0, 10),
      payment_status: entry.paymentStatus ?? null,
      subtotal_minor: entry.subtotalMinor ?? null,
      discount_minor: entry.discountMinor ?? 0,
      tax_minor: entry.taxMinor ?? 0,
    })),
  });
}

export async function calculateInventoryForecastWithPython(
  products: Product[],
  entries: LocalEntry[],
  asOf: string,
  branchId?: string,
): Promise<ReplenishmentResponse["plans"] | null> {
  if (!products.length) return [];
  const productIds = new Set(products.map((product) => product.id));
  const start = new Date(asOf + "T00:00:00.000Z");
  start.setUTCDate(start.getUTCDate() - 29);
  const startDate = start.toISOString().slice(0, 10);
  const issues: Array<{ product_id: string; quantity_issued: number; occurred_on: string }> = [];

  for (const entry of entries) {
    if (entry.kind !== "sale") continue;
    const occurredOn = entry.createdAt.slice(0, 10);
    if (occurredOn < startDate || occurredOn > asOf) continue;
    if (branchId && (entry.branchId ?? "") !== branchId) continue;

    if (entry.productId) {
      if (entry.quantity && entry.quantity > 0 && productIds.has(entry.productId)) {
        issues.push({
          product_id: entry.productId,
          quantity_issued: entry.quantity,
          occurred_on: occurredOn,
        });
      }
      continue;
    }
    for (const line of entry.saleLines ?? []) {
      if (productIds.has(line.productId) && line.quantity > 0) {
        issues.push({
          product_id: line.productId,
          quantity_issued: line.quantity,
          occurred_on: occurredOn,
        });
      }
    }
  }

  const response = await postPython<ReplenishmentResponse>("/v1/inventory/replenishment-plan", {
    as_of: asOf,
    lookback_days: 30,
    lead_time_days: 14,
    review_period_days: 0,
    safety_stock_days: 0,
    items: products.map((product) => ({
      product_id: product.id,
      stock_on_hand: String(product.quantity),
      incoming_quantity: "0",
      order_multiple: "1",
    })),
    issues,
  });
  return response?.plans ?? null;
}


export type PythonLedgerAgingSummary = {
  as_of: string;
  documents: Array<{
    document_id: string;
    document_type: "receivable" | "payable";
    reference: string;
    currency: string;
    original_amount_minor: number;
    allocated_amount_minor: number;
    outstanding_minor: number;
    document_date: string;
    due_date: string | null;
    days_overdue: number | null;
    aging_bucket: "current" | "1_30" | "31_60" | "61_90" | "over_90" | "undated";
  }>;
  totals_by_currency: Record<string, Record<string, number>>;
};

export function calculateLedgerAgingWithPython(
  documents: Array<{
    document_id: string;
    document_type: "receivable" | "payable";
    reference: string;
    currency: string;
    amount_minor: number;
    document_date: string;
    due_date?: string | null;
  }>,
  allocations: Array<{
    allocation_id: string;
    document_id: string;
    currency: string;
    amount_minor: number;
    allocated_on: string;
  }>,
  asOf: string,
): Promise<PythonLedgerAgingSummary | null> {
  return postPython<PythonLedgerAgingSummary>("/v1/finance/ledger-aging", {
    as_of: asOf,
    documents,
    allocations,
  });
}
