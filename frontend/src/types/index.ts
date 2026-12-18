// Type definitions for Nexus OMS Frontend

export type UserRole = 'admin' | 'operator' | 'viewer';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  is_active: boolean;
  created_at: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface Approval {
  id: string;
  task_id: string;
  step_id: string;
  tool_name: string;
  description?: string;
  parameters: Record<string, unknown>;
  status: 'pending' | 'approved' | 'rejected' | 'expired';
  requested_by: number;
  decided_by?: number;
  decision_reason?: string;
  created_at: string;
  decided_at?: string;
}

export interface Order {
  id: number;
  customer_id: number;
  status: OrderStatus;
  total_amount: number;
  discount_percent: number;
  refunded_amount: number;
  inventory_reserved: boolean;
  idempotency_key?: string;
  items: OrderItem[];
  shipping_address?: Address;
  notes?: string;
  is_stuck: boolean;
  stuck_reason?: string;
  created_at: string;
  updated_at?: string;
}

export type OrderStatus = 
  | 'pending'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled'
  | 'stuck'
  | 'refunded';

export interface OrderItem {
  id?: number;
  product_id: number;
  product_name?: string;
  sku?: string;
  quantity: number;
  unit_price: number;
  line_total?: number;
}

export interface OrderCreate {
  customer_id: number;
  discount_percent?: number;
  items: Array<{ product_id: number; quantity: number }>;
  shipping_address?: Address;
  notes?: string;
  idempotency_key?: string;
}

export interface OrderUpdate {
  status?: OrderStatus;
  discount_percent?: number;
  notes?: string;
  is_stuck?: boolean;
  stuck_reason?: string;
}

export interface Address {
  street: string;
  city: string;
  state: string;
  zip: string;
}

export interface Customer {
  id: number;
  email: string;
  name: string;
  tier: 'standard' | 'premium' | 'vip';
  created_at: string;
  updated_at?: string;
}

export interface Product {
  id: number;
  sku: string;
  name: string;
  description?: string;
  price: number;
  stock_level: number;
  created_at: string;
  updated_at?: string;
}

// Agent Types
export interface AgentTaskRequest {
  task_description: string;
  order_id?: number;
  customer_id?: number;
  require_approval?: boolean;
}

export interface AgentTaskResponse {
  task_id: string;
  success: boolean;
  result: any;
  execution_trace: ExecutionTrace;
  message: string;
  requires_approval: boolean;
  pending_actions: PendingAction[];
}

export interface ExecutionTrace {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

export interface FlowNode {
  id: string;
  type: 'plan' | 'tool' | 'result';
  label: string;
  status: 'pending' | 'running' | 'success' | 'failed' | 'waiting_approval' | 'degraded';
  data: Record<string, any>;
  position: { x: number; y: number };
}

export interface FlowEdge {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
  style?: Record<string, any>;
}

export interface FlowData {
  nodes: FlowNode[];
  edges: FlowEdge[];
  task_id: string;
  status: string;
}

export interface PendingAction {
  approval_id: string;
  step_id: string;
  approval_node_id: string;
  tool_name: string;
  description: string;
  parameters: Record<string, any>;
}

export interface ToolInfo {
  name: string;
  description: string;
  permission_level: 'read' | 'low_risk_write' | 'high_risk_write';
  requires_approval: boolean;
  parameters: Record<string, ParameterInfo>;
}

export interface ParameterInfo {
  type: string;
  description: string;
}


export interface IntegrationProvider {
  id: 'aegis' | 'agentic-rag';
  name: string;
  status: 'configured' | 'needs_configuration';
  base_url: string | null;
  resource_label: 'workspace' | 'organization';
  api_docs_path: string;
  scope: string;
}

export interface IntegrationProviderTest {
  provider: string;
  status: 'connected' | 'not_configured' | 'unreachable' | 'error';
  message: string;
  citation_count: number;
}

export interface KnowledgeCitation {
  provider: 'aegis' | 'agentic-rag';
  document_id: string;
  document_name: string;
  chunk_index: number | null;
  excerpt: string;
  score: number;
  score_type: 'tfidf_cosine' | 'weighted_rrf';
}

export interface KnowledgeSearchResult {
  query: string;
  status: 'connected' | 'degraded';
  insufficient_evidence: boolean;
  providers: Array<{
    provider: string;
    status: 'connected' | 'not_configured' | 'unreachable' | 'error';
    error?: string;
    insufficient_evidence?: boolean;
    citations: KnowledgeCitation[];
  }>;
  citations: KnowledgeCitation[];
}
