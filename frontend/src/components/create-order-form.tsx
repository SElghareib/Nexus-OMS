'use client';

import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';

import { customersApi, ordersApi, productsApi } from '@/lib/api';
import { formatCurrency } from '@/lib/utils';
import type { Customer, Order, Product } from '@/types';

type OrderLineDraft = {
  rowId: number;
  productId: string;
  quantity: number;
};

type CreateOrderFormProps = {
  onCancel: () => void;
  onCreated: (order: Order) => void;
};

function newIdempotencyKey(): string {
  const randomPart = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`;

  return `order-${randomPart}`;
}

export function CreateOrderForm({ onCancel, onCreated }: CreateOrderFormProps) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customerId, setCustomerId] = useState('');
  const [discountPercent, setDiscountPercent] = useState('0');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<OrderLineDraft[]>([{ rowId: 1, productId: '', quantity: 1 }]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  // Reuse this key if a request is retried after a network failure; the API makes creation idempotent.
  const [idempotencyKey] = useState(newIdempotencyKey);

  useEffect(() => {
    let active = true;

    async function loadCatalog() {
      setCatalogLoading(true);
      setCatalogError(null);
      try {
        const [customerRows, productRows] = await Promise.all([
          customersApi.list(),
          productsApi.list(),
        ]);
        if (!active) return;
        setCustomers(customerRows);
        setProducts(productRows);
      } catch (cause) {
        if (active) setCatalogError(cause instanceof Error ? cause.message : 'Unable to load the customer and product lists.');
      } finally {
        if (active) setCatalogLoading(false);
      }
    }

    void loadCatalog();
    return () => {
      active = false;
    };
  }, []);

  const estimate = useMemo(() => {
    const subtotal = lines.reduce((total, line) => {
      const product = products.find((item) => String(item.id) === line.productId);
      return total + (product ? product.price * line.quantity : 0);
    }, 0);
    const discount = Number(discountPercent);
    return subtotal * (1 - (Number.isFinite(discount) ? discount : 0) / 100);
  }, [discountPercent, lines, products]);

  function updateLine(rowId: number, patch: Partial<OrderLineDraft>) {
    setLines((current) => current.map((line) => line.rowId === rowId ? { ...line, ...patch } : line));
  }

  function addLine() {
    setLines((current) => {
      const nextRowId = Math.max(...current.map((line) => line.rowId), 0) + 1;
      return [...current, { rowId: nextRowId, productId: '', quantity: 1 }];
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const discount = Number(discountPercent);
    if (!customerId) {
      setError('Choose a customer before creating the order.');
      return;
    }
    if (!Number.isFinite(discount) || discount < 0 || discount > 100) {
      setError('Discount must be a number between 0 and 100.');
      return;
    }

    const selectedLines = lines.map((line) => ({
      product_id: Number(line.productId),
      quantity: line.quantity,
    }));
    if (selectedLines.some((line) => !line.product_id || !Number.isSafeInteger(line.quantity) || line.quantity < 1)) {
      setError('Choose a product and enter a whole-number quantity for every line.');
      return;
    }

    for (const line of selectedLines) {
      const product = products.find((item) => item.id === line.product_id);
      if (!product) {
        setError('One of the selected products is no longer available. Reload the catalog and try again.');
        return;
      }
      if (line.quantity > product.stock_level) {
        setError(`${product.name} has only ${product.stock_level} units available.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const created = await ordersApi.create({
        customer_id: Number(customerId),
        discount_percent: discount,
        items: selectedLines,
        notes: notes.trim() || undefined,
        idempotency_key: idempotencyKey,
      });
      onCreated(created);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The order could not be created.');
    } finally {
      setSubmitting(false);
    }
  }

  const selectedProductIds = lines.map((line) => line.productId).filter(Boolean);

  return (
    <section className="overflow-hidden rounded-2xl border border-cyan-200 bg-white shadow-lg shadow-cyan-950/5">
      <div className="flex flex-col justify-between gap-3 border-b border-slate-100 bg-slate-950 px-6 py-5 text-white sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-cyan-300">Order entry</p>
          <h2 className="mt-1 text-xl font-semibold">Create a new order</h2>
          <p className="mt-1 text-sm text-slate-300">Choose a customer and add the products they want to purchase.</p>
        </div>
        <button type="button" onClick={onCancel} className="self-start rounded-lg border border-white/15 px-3 py-2 text-sm text-slate-200 transition hover:bg-white/10">
          Close
        </button>
      </div>

      {catalogLoading ? (
        <div className="p-8 text-sm text-slate-500">Loading customers and products…</div>
      ) : catalogError ? (
        <div className="space-y-4 p-6">
          <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{catalogError}</p>
          <p className="text-sm text-slate-500">The order form needs the customer and product catalog before it can be submitted.</p>
        </div>
      ) : customers.length === 0 || products.length === 0 ? (
        <div className="p-6 text-sm text-slate-600">
          {customers.length === 0 ? 'No customers are available. Add a customer before creating an order.' : 'No products are available. Add products before creating an order.'}
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6 p-6">
          {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

          <div className="grid gap-5 md:grid-cols-[1fr_180px]">
            <label className="block text-sm font-medium text-slate-700">
              Customer
              <select
                value={customerId}
                onChange={(event) => setCustomerId(event.target.value)}
                required
                className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
              >
                <option value="">Select a customer</option>
                {customers.map((customer) => (
                  <option key={customer.id} value={customer.id}>{customer.name} · {customer.email}</option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Discount (%)
              <input
                type="number"
                min="0"
                max="100"
                step="0.01"
                value={discountPercent}
                onChange={(event) => setDiscountPercent(event.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
              />
            </label>
          </div>

          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Order items</h3>
                <p className="mt-1 text-xs text-slate-500">Prices are taken from the product catalog, not from browser input.</p>
              </div>
              <button type="button" onClick={addLine} className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-cyan-700 transition hover:border-cyan-300 hover:bg-cyan-50">
                <Plus size={15} /> Add item
              </button>
            </div>

            <div className="space-y-3">
              {lines.map((line, index) => {
                const product = products.find((item) => String(item.id) === line.productId);
                const availableOptions = products.filter((item) =>
                  item.stock_level > 0 && (!selectedProductIds.includes(String(item.id)) || line.productId === String(item.id))
                );

                return (
                  <div key={line.rowId} className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-[minmax(0,1fr)_110px_40px] sm:items-end">
                    <label className="block min-w-0 text-sm font-medium text-slate-700">
                      Product {index + 1}
                      <select
                        aria-label={`Product ${index + 1}`}
                        value={line.productId}
                        onChange={(event) => updateLine(line.rowId, { productId: event.target.value })}
                        required
                        className="mt-2 w-full min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-cyan-500"
                      >
                        <option value="">Select a product</option>
                        {availableOptions.map((item) => (
                          <option key={item.id} value={item.id}>{item.name} · {item.sku} · {formatCurrency(item.price)}</option>
                        ))}
                      </select>
                      {product && <span className="mt-1 block text-xs font-normal text-slate-500">{product.stock_level} units available · {formatCurrency(product.price)} each</span>}
                    </label>
                    <label className="block text-sm font-medium text-slate-700">
                      Quantity
                      <input
                        type="number"
                        min="1"
                        max={product?.stock_level ?? undefined}
                        step="1"
                        value={line.quantity}
                        onChange={(event) => updateLine(line.rowId, { quantity: Number(event.target.value) })}
                        required
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-cyan-500"
                      />
                    </label>
                    <button
                      type="button"
                      aria-label={`Remove item ${index + 1}`}
                      disabled={lines.length === 1}
                      onClick={() => setLines((current) => current.filter((item) => item.rowId !== line.rowId))}
                      className="grid h-10 w-10 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 transition hover:border-red-200 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-30"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          <label className="block text-sm font-medium text-slate-700">
            Order notes <span className="font-normal text-slate-400">· optional</span>
            <textarea
              rows={3}
              maxLength={4000}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder="Delivery instructions or context for the operations team"
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-cyan-500 focus:ring-2 focus:ring-cyan-100"
            />
          </label>

          <div className="flex flex-col justify-between gap-4 rounded-xl bg-slate-50 p-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">Estimated total</p>
              <p className="mt-1 text-xl font-semibold text-slate-950">{formatCurrency(estimate)}</p>
              <p className="mt-1 max-w-xl text-xs leading-5 text-slate-500">Final price and inventory are recalculated and checked by the server when the order is submitted.</p>
            </div>
            <div className="flex gap-3">
              <button type="button" onClick={onCancel} disabled={submitting} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-white disabled:opacity-50">Cancel</button>
              <button type="submit" disabled={submitting} className="rounded-lg bg-slate-950 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50">
                {submitting ? 'Creating order…' : 'Create order'}
              </button>
            </div>
          </div>
        </form>
      )}
    </section>
  );
}
