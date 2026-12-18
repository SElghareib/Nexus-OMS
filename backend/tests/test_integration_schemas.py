"""Machine-facing API schemas must not expose unrelated customer data."""

from app.schemas.integration_schemas import ServiceOrderResponse


def test_service_order_contract_excludes_free_text_and_shipping_details():
    response = ServiceOrderResponse.model_validate(
        {
            "id": 12,
            "customer_id": 7,
            "status": "stuck",
            "total_amount": "245.50",
            "discount_percent": "10.00",
            "refunded_amount": "0.00",
            "inventory_reserved": True,
            "items": [
                {
                    "id": 1,
                    "product_id": 3,
                    "product_name": "Advanced Widget",
                    "sku": "PROD-0003",
                    "quantity": 2,
                    "unit_price": "136.39",
                    "line_total": "272.78",
                }
            ],
            "is_stuck": True,
            "created_at": "2026-12-01T10:00:00Z",
            "updated_at": None,
            "shipping_address": {"street": "private address"},
            "notes": "internal customer conversation",
            "stuck_reason": "contains free-text operational details",
            "idempotency_key": "internal-retry-key",
        }
    )

    payload = response.model_dump()

    assert payload["id"] == 12
    assert payload["items"][0]["sku"] == "PROD-0003"
    assert "shipping_address" not in payload
    assert "notes" not in payload
    assert "stuck_reason" not in payload
    assert "idempotency_key" not in payload
