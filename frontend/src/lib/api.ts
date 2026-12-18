import type {
  AgentTaskRequest,
  AgentTaskResponse,
  Approval,
  Customer,
  FlowData,
  LoginRequest,
  IntegrationProvider,
  IntegrationProviderTest,
  KnowledgeSearchResult,
  Order,
  OrderCreate,
  OrderUpdate,
  Product,
  User,
} from '@/types';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? '';

type QueryValue = string | number | boolean | undefined;

function buildUrl(path: string, query?: Record<string, QueryValue>): string {
  const url = new URL(`${API_BASE_URL}${path}`, window.location.origin);
  Object.entries(query ?? {}).forEach(([key, value]) => {
    if (value !== undefined && value !== '') url.searchParams.set(key, String(value));
  });
  return url.toString();
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(buildUrl(path), {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  });

  if (!response.ok) {
    if (response.status === 401 && !path.startsWith('/api/v1/auth/')) {
      window.dispatchEvent(new Event('nexus:unauthorized'));
    }
    let detail = `Request failed with status ${response.status}`;
    try {
      const body = (await response.json()) as { detail?: string | { msg?: string }[] };
      if (typeof body.detail === 'string') detail = body.detail;
      else if (Array.isArray(body.detail)) detail = body.detail.map((item) => item.msg).join(', ');
    } catch {
      // Preserve the status-based message for non-JSON responses.
    }
    throw new Error(detail);
  }

  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export interface OrderStats {
  total_orders: number;
  stuck_orders: number;
  active_orders: number;
  order_value: number;
}

export const ordersApi = {
  stats() {
    return request<OrderStats>('/api/v1/orders/stats');
  },
  list(status?: string, skip = 0, limit = 50) {
    const query = new URLSearchParams({ skip: String(skip), limit: String(limit) });
    if (status) query.set('status_filter', status);
    return request<Order[]>(`/api/v1/orders?${query.toString()}`);
  },
  get(id: number) {
    return request<Order>(`/api/v1/orders/${id}`);
  },
  create(payload: OrderCreate) {
    return request<Order>('/api/v1/orders', { method: 'POST', body: JSON.stringify(payload) });
  },
  update(id: number, payload: OrderUpdate) {
    return request<Order>(`/api/v1/orders/${id}`, { method: 'PATCH', body: JSON.stringify(payload) });
  },
  remove(id: number) {
    return request<void>(`/api/v1/orders/${id}`, { method: 'DELETE' });
  },
};

export const customersApi = {
  list() {
    return request<Customer[]>('/api/v1/customers');
  },
};

export const productsApi = {
  list() {
    return request<Product[]>('/api/v1/products');
  },
};

export const agentApi = {
  runTask(task: string, orderId?: number, customerId?: number) {
    const payload: AgentTaskRequest = {
      task_description: task,
      order_id: orderId,
      customer_id: customerId,
      require_approval: true,
    };
    return request<AgentTaskResponse>('/api/v1/agent/run', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  getFlowData(taskId: string) {
    return request<FlowData>(`/api/v1/agent/flow/${encodeURIComponent(taskId)}`);
  },
  getRecentFlows(limit = 20) {
    return request<FlowData[]>(`/api/v1/flow/recent?limit=${limit}`);
  },
  healthCheck() {
    return request<{ status: string; agent_core: string }>('/api/v1/agent/health');
  },
};

export const authApi = {
  login(payload: LoginRequest) {
    return request<{ user: User; token_type: string }>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
  logout() {
    return request<void>('/api/v1/auth/logout', { method: 'POST' });
  },
  me() {
    return request<User>('/api/v1/auth/me');
  },
};

export const approvalsApi = {
  list(status?: Approval['status']) {
    const query = status ? `?status_filter=${encodeURIComponent(status)}` : '';
    return request<Approval[]>(`/api/v1/approvals${query}`);
  },
  approve(id: string, reason?: string) {
    return request<Approval>(`/api/v1/approvals/${id}/approve`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
  reject(id: string, reason?: string) {
    return request<Approval>(`/api/v1/approvals/${id}/reject`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
  },
};

export const healthApi = {
  check() {
    return request<{ status: string; service: string; version: string }>('/health');
  },
};


export const integrationsApi = {
  providers() {
    return request<{ providers: IntegrationProvider[]; api_docs_path: string }>('/api/v1/integrations/providers');
  },
  testProvider(providerId: string) {
    return request<IntegrationProviderTest>(`/api/v1/integrations/providers/${encodeURIComponent(providerId)}/test`, {
      method: 'POST',
    });
  },
  searchKnowledge(query: string, topK = 5) {
    return request<KnowledgeSearchResult>('/api/v1/integrations/knowledge/search', {
      method: 'POST',
      body: JSON.stringify({ query, top_k: topK }),
    });
  },
};
