"""Read-only Supabase access using the authenticated user's JWT and RLS."""
from datetime import date, datetime, time, timedelta, timezone
from typing import Any
from collections import defaultdict
from decimal import Decimal
from uuid import UUID

import httpx
from fastapi import HTTPException

from app.adapters.local_records import local_entry_to_financial_entry
from app.domain.finance import summarize_finances
from app.domain.inventory import InventoryItem, value_inventory
from app.domain.replenishment import ReplenishmentItem, StockIssue, plan_replenishment
from app.domain.ledger import LedgerDocument, PaymentAllocation, age_open_documents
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
        self.headers={"apikey":publishable_key,"Authorization":f"Bearer {access_token}","Accept":"application/json"}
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
    """Read synced commerce entries after membership and permission checks."""
    client=SupabaseUserRestClient(supabase_url,publishable_key,user.access_token,transport=transport)
    try:
        memberships=client.select_rows(
            "business_memberships",
            {"select":"business_id,role,permissions,status","user_id":f"eq.{user.user_id}","business_id":f"eq.{business_id}"},
            page_size=100,
        )
        if not memberships or not _has_permission(memberships[0],"sales.read") or not _has_permission(memberships[0],"finance.read"):
            raise HTTPException(status_code=403,detail="Active membership with sales.read and finance.read permissions is required")

        filters={
            "select":"id,kind,amount_minor,currency,created_at,payment_status,subtotal_minor,discount_minor,tax_minor,branch_id",
            "business_id":f"eq.{business_id}",
            "currency":f"eq.{currency.strip().upper()}",
            "order":"created_at.asc,id.asc",
        }
        date_filters=[]
        if start_date:
            date_filters.append(f"created_at.gte.{datetime.combine(start_date,time.min,tzinfo=timezone.utc).isoformat()}")
        if end_date:
            exclusive_end=end_date+timedelta(days=1)
            date_filters.append(f"created_at.lt.{datetime.combine(exclusive_end,time.min,tzinfo=timezone.utc).isoformat()}")
        if date_filters:
            filters["and"]="("+",".join(date_filters)+")"
        if branch_id:
            filters["branch_id"]=f"eq.{branch_id}"
        rows=client.select_rows("commerce_entries",filters)
        local_rows=[]
        for row in rows:
            if branch_id and str(row.get("branch_id"))!=str(branch_id):
                continue
            local_rows.append({
                "id":row.get("id"),"kind":row.get("kind"),"amountMinor":row.get("amount_minor"),
                "currency":row.get("currency"),"createdAt":row.get("created_at"),
                "paymentStatus":row.get("payment_status"),"subtotalMinor":row.get("subtotal_minor"),
                "discountMinor":row.get("discount_minor") or 0,"taxMinor":row.get("tax_minor") or 0,
            })
        entries=[local_entry_to_financial_entry(row) for row in local_rows]
        summary=summarize_finances(entries,currency=currency,start_date=start_date,end_date=end_date)
        return {"source":"synced_cloud_records_only","business_id":str(business_id),
                "currency":summary.currency,"record_count":len(entries),"summary":summary}
    finally:
        client.close()


def _require_membership(client: SupabaseUserRestClient, user: AuthenticatedUser, business_id: UUID) -> dict[str,Any]:
    memberships=client.select_rows(
        "business_memberships",
        {"select":"business_id,role,permissions,status","user_id":f"eq.{user.user_id}","business_id":f"eq.{business_id}"},
        page_size=100,
    )
    if not memberships or memberships[0].get("status")!="active":
        raise HTTPException(status_code=403,detail="You are not an active member of this business")
    return memberships[0]

def _require_permissions(membership: dict[str,Any], *permissions: str) -> None:
    if not all(_has_permission(membership,key) for key in permissions):
        raise HTTPException(status_code=403,detail="Your business role does not permit this calculation")

def _date_from_timestamp(value: Any) -> date:
    if not isinstance(value,str):
        raise HTTPException(status_code=502,detail="A cloud record has an invalid timestamp")
    try:
        return datetime.fromisoformat(value.replace("Z","+00:00")).date()
    except ValueError as exc:
        raise HTTPException(status_code=502,detail="A cloud record has an invalid timestamp") from exc

def cloud_inventory_valuation(
    *, user: AuthenticatedUser, business_id: UUID, branch_id: UUID | None,
    currency: str | None, supabase_url: str, publishable_key: str,
    transport: httpx.BaseTransport | None = None,
) -> dict[str,Any]:
    """Value current synchronized product quantities, keeping currencies separate."""
    client=SupabaseUserRestClient(supabase_url,publishable_key,user.access_token,transport=transport)
    try:
        membership=_require_membership(client,user,business_id)
        _require_permissions(membership,"inventory.read")
        filters={
            "select":"id,name,quantity,cost_minor,reorder_level,currency,branch_id",
            "business_id":f"eq.{business_id}",
            "order":"name.asc,id.asc",
        }
        if currency:
            filters["currency"]=f"eq.{currency.strip().upper()}"
        if branch_id:
            filters["branch_id"]=f"eq.{branch_id}"
        rows=client.select_rows("products",filters)
        grouped=defaultdict(list)
        for row in rows:
            if branch_id and str(row.get("branch_id"))!=str(branch_id):
                continue
            code=str(row.get("currency") or "").strip().upper()
            if not code:
                raise HTTPException(status_code=502,detail="A product has no currency")
            grouped[code].append(InventoryItem(
                product_id=str(row["id"]),name=str(row.get("name") or ""),
                quantity=Decimal(str(row.get("quantity",0))),
                unit_cost_minor=int(row.get("cost_minor",0)),
                reorder_level=Decimal(str(row.get("reorder_level",0))),
            ))
        valuations={}
        for code,items in grouped.items():
            valued=value_inventory(items)
            valuations[code]={
                "items":valued,
                "total_stock_value_minor":sum(item.stock_value_minor for item in valued),
                "reorder_alert_count":sum(item.below_reorder_level for item in valued),
            }
        return {"source":"synced_cloud_records_only","business_id":str(business_id),
                "product_count":sum(len(items) for items in grouped.values()),"valuations_by_currency":dict(valuations)}
    finally:
        client.close()

def cloud_replenishment_plan(
    *, user: AuthenticatedUser, business_id: UUID, as_of: date, lookback_days: int,
    lead_time_days: int, review_period_days: int, safety_stock_days: int,
    branch_id: UUID | None, supabase_url: str, publishable_key: str,
    transport: httpx.BaseTransport | None = None,
) -> dict[str,Any]:
    """Plan stock using synced product quantities, sale issues and ordered POs."""
    client=SupabaseUserRestClient(supabase_url,publishable_key,user.access_token,transport=transport)
    try:
        membership=_require_membership(client,user,business_id)
        _require_permissions(membership,"inventory.read","procurement.read")
        product_filters={
            "select":"id,name,quantity,reorder_level,currency,branch_id",
            "business_id":f"eq.{business_id}",
            "order":"name.asc,id.asc",
        }
        if branch_id:
            product_filters["branch_id"]=f"eq.{branch_id}"
        products=client.select_rows("products",product_filters)
        product_by_id={str(row["id"]):row for row in products if not branch_id or str(row.get("branch_id"))==str(branch_id)}
        if not product_by_id:
            return {"source":"synced_cloud_records_only","business_id":str(business_id),"plans":[],"product_count":0}
        start=as_of-timedelta(days=lookback_days-1)
        movement_filters={
            "select":"product_id,quantity_delta,occurred_at,branch_id",
            "business_id":f"eq.{business_id}",
            "movement_type":"eq.sale",
            "quantity_delta":"lt.0",
            "and":f"(occurred_at.gte.{datetime.combine(start,time.min,tzinfo=timezone.utc).isoformat()},occurred_at.lt.{datetime.combine(as_of+timedelta(days=1),time.min,tzinfo=timezone.utc).isoformat()})",
            "order":"occurred_at.asc,id.asc",
        }
        if branch_id:
            movement_filters["branch_id"]=f"eq.{branch_id}"
        movements=client.select_rows("inventory_movements",movement_filters)
        purchase_filters={
            "select":"id,status,items,branch_id",
            "business_id":f"eq.{business_id}",
            "status":"eq.ordered",
        }
        if branch_id:
            purchase_filters["branch_id"]=f"eq.{branch_id}"
        orders=client.select_rows("purchase_orders",purchase_filters)
        incoming=defaultdict(Decimal)
        for order in orders:
            if branch_id and str(order.get("branch_id"))!=str(branch_id):
                continue
            lines=order.get("items")
            if not isinstance(lines,list):
                raise HTTPException(status_code=502,detail="A purchase order has invalid line data")
            for line in lines:
                if not isinstance(line,dict):
                    raise HTTPException(status_code=502,detail="A purchase order has invalid line data")
                product_id=str(line.get("productId") or "")
                if product_id not in product_by_id:
                    continue
                try:
                    ordered=Decimal(str(line.get("quantity",0)))
                    received=Decimal(str(line.get("receivedQuantity",0)))
                except Exception as exc:
                    raise HTTPException(status_code=502,detail="A purchase order has invalid quantities") from exc
                if not ordered.is_finite() or not received.is_finite() or ordered<0 or received<0:
                    raise HTTPException(status_code=502,detail="A purchase order has invalid quantities")
                incoming[product_id]+=max(Decimal("0"),ordered-received)
        issues=[]
        for movement in movements:
            product_id=str(movement.get("product_id") or "")
            if product_id not in product_by_id:
                continue
            try:
                quantity=Decimal(str(movement.get("quantity_delta")))
            except Exception as exc:
                raise HTTPException(status_code=502,detail="An inventory movement has invalid quantity") from exc
            if not quantity.is_finite() or quantity>=0:
                raise HTTPException(status_code=502,detail="A sale inventory movement must have a negative quantity")
            occurred=_date_from_timestamp(movement.get("occurred_at"))
            if occurred<=as_of:
                issues.append(StockIssue(product_id,abs(quantity),occurred))
        items=[]
        for product_id,row in product_by_id.items():
            try:
                stock=Decimal(str(row.get("quantity",0)))
            except Exception as exc:
                raise HTTPException(status_code=502,detail="A product has invalid stock quantity") from exc
            items.append(ReplenishmentItem(product_id,stock,incoming[product_id],Decimal("1")))
        plans=plan_replenishment(items,issues,as_of=as_of,lookback_days=lookback_days,
            lead_time_days=lead_time_days,review_period_days=review_period_days,
            safety_stock_days=safety_stock_days)
        details=[]
        for plan in plans:
            product=product_by_id[plan.product_id]
            details.append({"product_id":plan.product_id,"product_name":product.get("name",""),
                "currency":product.get("currency"),"reorder_level":product.get("reorder_level",0),"plan":plan})
        return {"source":"synced_cloud_records_only","business_id":str(business_id),
                "lookback_days":lookback_days,"as_of":as_of,"plans":details,"product_count":len(details),
                "assumptions":{"stock_basis":"products.quantity","incoming_basis":"remaining quantities on ordered purchase orders",
                    "demand_basis":"negative sale inventory movements","order_multiple":"1 (no supplier pack-size field exists)"}}
    finally:
        client.close()


def _parse_iso_date(value: Any, *, field: str) -> date:
    if isinstance(value,date) and not isinstance(value,datetime):
        return value
    if not isinstance(value,str) or not value.strip():
        raise HTTPException(status_code=502,detail=f"A cloud record has an invalid {field}")
    try:
        return datetime.fromisoformat(value.replace("Z","+00:00")).date()
    except ValueError:
        try:
            return date.fromisoformat(value[:10])
        except ValueError as exc:
            raise HTTPException(status_code=502,detail=f"A cloud record has an invalid {field}") from exc

def cloud_ledger_aging(
    *, user: AuthenticatedUser, business_id: UUID, as_of: date, branch_id: UUID | None,
    supabase_url: str, publishable_key: str, transport: httpx.BaseTransport | None = None,
) -> dict[str,Any]:
    """Build invoice-linked AR/AP aging from synchronized records only."""
    client=SupabaseUserRestClient(supabase_url,publishable_key,user.access_token,transport=transport)
    try:
        membership=_require_membership(client,user,business_id)
        if not _has_permission(membership,"finance.read"):
            raise HTTPException(status_code=403,detail="finance.read permission is required")
        can_receivables=_has_permission(membership,"sales.read")
        can_payables=_has_permission(membership,"procurement.read")
        if not can_receivables and not can_payables:
            raise HTTPException(status_code=403,detail="sales.read or procurement.read permission is required")

        documents=[]
        warnings={"legacy_part_paid_supplier_invoices_without_amount_paid":0,"disputed_supplier_invoices_excluded":0}
        document_ids=set()
        legacy_part_paid_ids=set()
        gross_amount_by_document={}
        if can_receivables:
            filters={"select":"id,description,amount_minor,currency,created_at,due_date,receipt_reference,branch_id,payment_status",
                "business_id":f"eq.{business_id}","kind":"eq.sale","payment_status":"eq.credit",
                "order":"created_at.asc,id.asc"}
            if branch_id: filters["branch_id"]=f"eq.{branch_id}"
            rows=client.select_rows("commerce_entries",filters)
            refund_filters={"select":"id,related_entry_id,amount_minor,created_at,branch_id",
                "business_id":f"eq.{business_id}","kind":"eq.refund","payment_status":"eq.credit",
                "related_entry_id":"not.is.null",
                "created_at":f"lt.{datetime.combine(as_of+timedelta(days=1),time.min,tzinfo=timezone.utc).isoformat()}",
                "order":"created_at.asc,id.asc"}
            if branch_id: refund_filters["branch_id"]=f"eq.{branch_id}"
            refund_rows=client.select_rows("commerce_entries",refund_filters)
            refunded_by_sale=defaultdict(int)
            for refund in refund_rows:
                related_id=str(refund.get("related_entry_id") or "")
                if related_id:
                    refunded_by_sale[related_id]+=int(refund.get("amount_minor") or 0)
            for row in rows:
                if branch_id and str(row.get("branch_id") or "")!=str(branch_id): continue
                doc_date=_parse_iso_date(row.get("created_at"),field="sale date")
                if doc_date>as_of: continue
                doc_id=str(row["id"])
                gross_amount=int(row.get("amount_minor") or 0)
                gross_amount_by_document[doc_id]=gross_amount
                amount=max(0,gross_amount-refunded_by_sale.get(doc_id,0))
                if amount<=0: continue
                currency=str(row.get("currency") or "").strip().upper()
                documents.append(LedgerDocument(doc_id,"receivable",
                    str(row.get("receipt_reference") or row.get("description") or doc_id),
                    currency,amount,doc_date,_parse_iso_date(row.get("due_date"),field="sale due date") if row.get("due_date") else None))
                document_ids.add(doc_id)

        if can_payables:
            filters={"select":"id,branch_id,payload,created_at","business_id":f"eq.{business_id}",
                "record_type":"eq.supplier_invoice","order":"created_at.asc,id.asc"}
            if branch_id: filters["branch_id"]=f"eq.{branch_id}"
            rows=client.select_rows("business_operational_records",filters)
            for row in rows:
                if branch_id and str(row.get("branch_id") or "")!=str(branch_id): continue
                payload=row.get("payload")
                if not isinstance(payload,dict): raise HTTPException(status_code=502,detail="A supplier invoice has invalid payload data")
                status=str(payload.get("status") or "unpaid")
                if status=="paid": continue
                if status=="disputed":
                    warnings["disputed_supplier_invoices_excluded"]+=1
                    continue
                invoice_date=_parse_iso_date(payload.get("invoiceDate") or row.get("created_at"),field="invoice date")
                if invoice_date>as_of: continue
                due_date=_parse_iso_date(payload.get("dueDate"),field="invoice due date") if payload.get("dueDate") else None
                try:
                    amount=int(payload.get("amountMinor"))
                except (TypeError,ValueError) as exc:
                    raise HTTPException(status_code=502,detail="A supplier invoice has an invalid amount") from exc
                if amount<=0: continue
                currency=str(payload.get("currency") or "").strip().upper()
                doc_id=str(row["id"])
                gross_amount_by_document[doc_id]=amount
                documents.append(LedgerDocument(doc_id,"payable",
                    str(payload.get("invoiceNumber") or doc_id),currency,amount,invoice_date,due_date))
                document_ids.add(doc_id)
                if status=="part_paid":
                    legacy_part_paid_ids.add(doc_id)

        allocation_filters={"select":"id,document_type,receivable_entry_id,supplier_invoice_id,currency,amount_minor,allocated_at,branch_id",
            "business_id":f"eq.{business_id}",
            "allocated_at":f"lt.{datetime.combine(as_of+timedelta(days=1),time.min,tzinfo=timezone.utc).isoformat()}",
            "order":"allocated_at.asc,id.asc"}
        if branch_id: allocation_filters["branch_id"]=f"eq.{branch_id}"
        allocation_rows=client.select_rows("financial_payment_allocations",allocation_filters)
        allocations=[]
        allocated_document_ids=set()
        for row in allocation_rows:
            raw_document_id=row.get("receivable_entry_id") if row.get("document_type")=="receivable" else row.get("supplier_invoice_id")
            document_id=str(raw_document_id or "")
            if document_id not in document_ids: continue
            allocated_document_ids.add(document_id)
            allocations.append(PaymentAllocation(str(row["id"]),document_id,
                str(row.get("currency") or "").upper(),int(row.get("amount_minor") or 0),
                _parse_iso_date(row.get("allocated_at"),field="allocation date")))
        if legacy_part_paid_ids:
            unquantified=legacy_part_paid_ids-allocated_document_ids
            warnings["legacy_part_paid_supplier_invoices_without_amount_paid"]=len(unquantified)
            documents=[doc for doc in documents if doc.document_id not in unquantified]
            document_ids.difference_update(unquantified)
            allocations=[allocation for allocation in allocations if allocation.document_id in document_ids]
        remaining_by_document={doc.document_id:doc.amount_minor for doc in documents}
        document_type_by_id={doc.document_id:doc.document_type for doc in documents}
        total_allocated_by_document=defaultdict(int)
        for allocation in allocations:
            total_allocated_by_document[allocation.document_id]+=allocation.amount_minor
        for document_id,total_allocated in total_allocated_by_document.items():
            if total_allocated>gross_amount_by_document.get(document_id,0):
                raise HTTPException(status_code=502,detail="Cloud payment allocations exceed the original invoice amount")
        credit_balances=defaultdict(int)
        capped_allocations=[]
        for allocation in allocations:
            available=remaining_by_document.get(allocation.document_id,0)
            if document_type_by_id.get(allocation.document_id)=="payable":
                capped_allocations.append(allocation)
                remaining_by_document[allocation.document_id]=max(0,available-allocation.amount_minor)
                continue
            applied=min(available,allocation.amount_minor)
            excess=allocation.amount_minor-applied
            if applied>0:
                capped_allocations.append(PaymentAllocation(allocation.allocation_id,allocation.document_id,
                    allocation.currency,applied,allocation.allocated_on))
                remaining_by_document[allocation.document_id]=available-applied
            if excess>0 and document_type_by_id.get(allocation.document_id)=="receivable":
                credit_balances[allocation.currency]+=excess
        allocations=capped_allocations
        try:
            summary=age_open_documents(documents,allocations,as_of=as_of)
        except ValueError as exc:
            raise HTTPException(status_code=502,detail="Cloud invoice allocation data failed validation") from exc
        return {"source":"synced_cloud_records_only","business_id":str(business_id),
            "as_of":as_of,"document_count":len(documents),"allocation_count":len(allocations),
            "receivables_enabled":can_receivables,"payables_enabled":can_payables,
            "warnings":warnings,"customer_credit_balances_by_currency":dict(credit_balances),"summary":summary}
    finally:
        client.close()
