"""Read-only Supabase access using the authenticated user's JWT and RLS."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Any
from uuid import UUID

import httpx
from fastapi import HTTPException

from app.adapters.local_records import local_entry_to_financial_entry
from app.domain.finance import summarize_finances
from app.security import AuthenticatedUser

ROLE_DEFAULTS={
    "manager":{"sales.read","sales.write","inventory.read","inventory.write","customers.read","customers.write","procurement.read","procurement.write","finance.read","reports.read","team.read"},
    "cashier":{"sales.read","sales.write","customers.read","customers.write"},
    "stock_controller":{"inventory.read","inventory.write","procurement.read","procurement.write"},
    "staff":{"sales.read","sales.write","inventory.read","customers.read","customers.write"},
}

class SupabaseUserRestClient:
    """PostgREST client that always forwards the user's JWT, never service role."""
    def __init__(self, supabase_url: str, publishable_key: str, access_token: str,
                 *, transport: httpx.BaseTransport | None = None, timeout: float = 12.0):
        if not supabase_url.strip() or not publishable_key.strip() or not access_token.strip():
            raise ValueError("Supabase URL, publishable key and user access token are required")
        self.base_url=supabase_url.rstrip("/")
        self.headers={
            "apikey":publishable_key,
            "Authorization":f"Bearer {access_token}",
            "Accept":"application/json",
        }
        self.client=httpx.Client(timeout=timeout,transport=transport)

    def close(self):
        self.client.close()

    def select_rows(self, table: str, params: dict[str,str], *, page_size: int=1000, max_rows: int=50000) -> list[dict[str,Any]]:
        rows=[]
        offset=0
        while True:
            headers={**self.headers,"Range":f"{offset}-{offset+page_size-1}","Range-Unit":"items"}
            try:
                response=self.client.get(f"{self.base_url}/rest/v1/{table}",params=params,headers=headers)
            except httpx.HTTPError as exc:
                raise HTTPException(status_code=502,detail="Unable to reach the business data service") from exc
            if response.status_code==401:
                raise HTTPException(status_code=401,detail="Supabase rejected the access token")
            if response.status_code==403:
                raise HTTPException(status_code=403,detail="The account is not permitted to read this business data")
            if response.status_code>=400:
                raise HTTPException(status_code=502,detail="Business data service returned an error")
            try:
                page=response.json()
            except ValueError as exc:
                raise HTTPException(status_code=502,detail="Business data service returned an invalid response") from exc
            if not isinstance(page,list) or any(not isinstance(row,dict) for row in page):
                raise HTTPException(status_code=502,detail="Business data service returned an unexpected record format")
            rows.extend(page)
            if len(rows)>max_rows:
                raise HTTPException(status_code=413,detail="The requested calculation exceeds the current 50,000-record limit")
            if len(page)<page_size:
                return rows
            offset+=page_size

def _has_permission(membership: dict[str,Any], permission: str) -> bool:
    if membership.get("status")!="active":
        return False
    role=membership.get("role")
    if role in {"owner","admin"}:
        return True
    overrides=membership.get("permissions")
    if isinstance(overrides,dict) and permission in overrides:
        return overrides[permission] is True
    return permission in ROLE_DEFAULTS.get(str(role),set())

def cloud_finance_summary(
    *, user: AuthenticatedUser, business_id: UUID, currency: str,
    start_date: date | None, end_date: date | None, branch_id: UUID | None,
    supabase_url: str, publishable_key: str, transport: httpx.BaseTransport | None = None,
) -> dict[str,Any]:
    """Read synced commerce entries after membership and permission checks.

    The Supabase user JWT is forwarded to PostgREST so database RLS remains
    active. Client-provided business IDs are checked against the caller's own
    membership row before any commerce data is queried.
    """
    client=SupabaseUserRestClient(supabase_url,publishable_key,user.access_token,transport=transport)
    try:
        memberships=client.select_rows(
            "business_memberships",
            {"select":"business_id,role,permissions,status","user_id":f"eq.{user.user_id}","business_id":f"eq.{business_id}"},
            page_size=100,
        )
        if not memberships:
            raise HTTPException(status_code=403,detail="You are not an active member of this business")
        membership=memberships[0]
        if not _has_permission(membership,"sales.read") or not _has_permission(membership,"finance.read"):
            raise HTTPException(status_code=403,detail="This calculation requires both sales.read and finance.read permissions")

        filters={
            "select":"id,kind,amount_minor,currency,created_at,payment_status,subtotal_minor,discount_minor,tax_minor,branch_id",
            "business_id":f"eq.{business_id}",
            "currency":f"eq.{currency.strip().upper()}",
            "order":"created_at.asc,id.asc",
        }
        if start_date:
            filters["created_at"]=f"gte.{datetime.combine(start_date,time.min,tzinfo=timezone.utc).isoformat()}"
        if end_date:
            exclusive_end=end_date+timedelta(days=1)
            end_filter=f"lt.{datetime.combine(exclusive_end,time.min,tzinfo=timezone.utc).isoformat()}"
            filters["created_at"]=f"{filters['created_at']},{end_filter}" if "created_at" in filters else end_filter
        if branch_id:
            filters["branch_id"]=f"eq.{branch_id}"

        rows=client.select_rows("commerce_entries",filters)
        local_rows=[]
        for row in rows:
            if branch_id and str(row.get("branch_id"))!=str(branch_id):
                continue
            local_rows.append({
                "id":row.get("id"),
                "kind":row.get("kind"),
                "amountMinor":row.get("amount_minor"),
                "currency":row.get("currency"),
                "createdAt":row.get("created_at"),
                "paymentStatus":row.get("payment_status"),
                "subtotalMinor":row.get("subtotal_minor"),
                "discountMinor":row.get("discount_minor") or 0,
                "taxMinor":row.get("tax_minor") or 0,
            })
        entries=[local_entry_to_financial_entry(row) for row in local_rows]
        summary=summarize_finances(entries,currency=currency,start_date=start_date,end_date=end_date)
        return {
            "source":"synced_cloud_records_only",
            "business_id":str(business_id),
            "currency":summary.currency,
            "record_count":len(entries),
            "summary":summary,
        }
    finally:
        client.close()
