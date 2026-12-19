import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

mkdirSync('screenshots', { recursive: true });

const admin = { id: 1, email: 'admin@nexus.dev', full_name: 'Nexus Administrator', role: 'admin', is_active: true, created_at: '2026-01-01T00:00:00Z' };
const order = {
  id: 12,
  customer_id: 7,
  status: 'stuck',
  total_amount: 245.5,
  discount_percent: 10,
  refunded_amount: 0,
  inventory_reserved: true,
  items: [{ id: 1, product_id: 3, product_name: 'Advanced Widget', sku: 'PROD-0003', quantity: 2, unit_price: 136.39, line_total: 272.78 }],
  notes: 'Demo order',
  is_stuck: true,
  stuck_reason: 'Address verification required',
  created_at: '2026-12-01T10:00:00Z',
};

async function mockApi(page: Page, authenticated = true, role = 'admin') {
  let approvalStatus = 'pending';
  const currentUser = { ...admin, role };
  await page.route('**/api/v1/auth/me', (route) => route.fulfill({
    status: authenticated ? 200 : 401,
    contentType: 'application/json',
    body: JSON.stringify(authenticated ? currentUser : { detail: 'Authentication required' }),
  }));
  await page.route('**/api/v1/auth/login', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'set-cookie': 'nexus_access_token=demo; Path=/; HttpOnly; SameSite=Lax' },
    body: JSON.stringify({ user: currentUser, token_type: 'bearer' }),
  }));
  await page.route('**/api/v1/orders/stats', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ total_orders: 200, stuck_orders: 28, active_orders: 74, order_value: 48291.5 }),
  }));
  await page.route(/\/api\/v1\/orders\?.*$/, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([order]),
  }));
  await page.route('**/api/v1/agent/health', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ status: 'healthy', agent_core: 'connected' }),
  }));
  await page.route('**/api/v1/flow/recent?limit=20', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{
      task_id: 'demo-task-0001',
      status: 'waiting_approval',
      nodes: [{ id: 'start', type: 'plan', label: 'Task Received', status: 'success', data: { request: 'Cancel order #12' }, position: { x: 0, y: 100 } }],
      edges: [],
    }]),
  }));
  await page.route('**/api/v1/agent/run', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      task_id: 'demo-task-0001',
      success: false,
      status: 'waiting_approval',
      result: null,
      execution_trace: { nodes: [], edges: [] },
      message: 'Task requires approval',
      requires_approval: true,
      pending_actions: [{ approval_id: 'approval-0001', step_id: 'step_2', approval_node_id: 'step_2_approval', tool_name: 'cancel_order', description: 'Cancel order', parameters: { order_id: 12 } }],
    }),
  }));
  await page.route('**/api/v1/agent/flow/demo-task-0001', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      task_id: 'demo-task-0001',
      status: 'waiting_approval',
      nodes: [
        { id: 'start', type: 'plan', label: 'Task Received', status: 'success', data: { request: 'Cancel order #12' }, position: { x: 0, y: 100 } },
        { id: 'step_0', type: 'plan', label: 'Step 1: get_order', status: 'success', data: { description: 'Verify order state', parameters: { order_id: 12 } }, position: { x: 250, y: 100 } },
        { id: 'step_0_result', type: 'result', label: 'Success', status: 'success', data: { tool: 'get_order', result: { id: 12, status: 'stuck' } }, position: { x: 520, y: 100 } },
        { id: 'step_1', type: 'plan', label: 'Step 2: search_operational_knowledge', status: 'success', data: { description: 'Find applicable cancellation guidance', parameters: { query: 'order cancellation policy' } }, position: { x: 250, y: 280 } },
        { id: 'step_1_result', type: 'result', label: 'Evidence retrieved', status: 'success', data: { tool: 'search_operational_knowledge', result: { status: 'connected', insufficient_evidence: false, providers: [{ provider: 'aegis', status: 'connected' }, { provider: 'agentic-rag', status: 'connected' }], citations: [{ provider: 'aegis', document_name: 'Cancellation policy', excerpt: 'Orders may be cancelled before dispatch. Once shipped, the request must be handled as a return.', score: 0.86 }] } }, position: { x: 1000, y: 280 } },
        { id: 'step_2', type: 'plan', label: 'Step 3: cancel_order', status: 'running', data: { description: 'Propose cancellation for administrator approval', parameters: { order_id: 12 } }, position: { x: 250, y: 460 } },
        { id: 'step_2_approval', type: 'result', label: 'Awaiting Approval', status: 'waiting_approval', data: { tool: 'cancel_order', parameters: { order_id: 12 }, knowledge_evidence: { status: 'connected', insufficient_evidence: false, providers: [{ provider: 'aegis', status: 'connected' }, { provider: 'agentic-rag', status: 'connected' }], citations: [{ provider: 'aegis', document_name: 'Cancellation policy', excerpt: 'Orders may be cancelled before dispatch. Once shipped, the request must be handled as a return.', score: 0.86 }] } }, position: { x: 650, y: 460 } },
      ],
      edges: [
        { id: 'start_step_0', source: 'start', target: 'step_0' },
        { id: 'step_0_result', source: 'step_0', target: 'step_0_result' },
        { id: 'result_step_1', source: 'step_0_result', target: 'step_1' },
        { id: 'step_1_result', source: 'step_1', target: 'step_1_result' },
        { id: 'result_step_2', source: 'step_1_result', target: 'step_2' },
        { id: 'step_2_approval', source: 'step_2', target: 'step_2_approval' },
      ],
    }),
  }));
  await page.route(/\/api\/v1\/approvals(?:\?.*)?$/, (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{
      id: 'approval-0001', task_id: 'demo-task-0001', step_id: 'step_2', tool_name: 'cancel_order', description: 'Cancel order after human approval', parameters: { order_id: 12 }, status: approvalStatus, requested_by: 2, decided_by: approvalStatus === 'approved' ? 1 : undefined, decision_reason: approvalStatus === 'approved' ? 'Verified with customer' : undefined, created_at: '2026-12-01T10:05:00Z', decided_at: approvalStatus === 'approved' ? '2026-12-01T10:06:00Z' : undefined,
    }]),
  }));
  await page.route('**/api/v1/approvals/approval-0001/approve', (route) => {
    approvalStatus = 'approved';
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'approval-0001', status: 'approved' }) });
  });
  await page.route('**/api/v1/approvals/approval-0001/reject', (route) => {
    approvalStatus = 'rejected';
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ id: 'approval-0001', status: 'rejected' }) });
  });
}

test('operator can sign in and inspect the command center', async ({ page }) => {
  await mockApi(page, false);
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: 'Sign in to Nexus' })).toBeVisible();
  await page.screenshot({ path: 'screenshots/login.png', fullPage: true });
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Order operations, under control/ })).toBeVisible();
  await expect(page.getByText('Exception queue')).toBeVisible();
  await page.screenshot({ path: 'screenshots/dashboard.png', fullPage: true });
});



test('operator can create an order from the customer and product catalog', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/v1/customers', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{ id: 7, name: 'Customer Seven', email: 'customer7@example.com', tier: 'standard', created_at: '2026-01-01T00:00:00Z' }]),
  }));
  await page.route('**/api/v1/products', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify([{ id: 3, sku: 'SKU-003', name: 'Demo Keyboard', price: 25, stock_level: 12, description: 'Test product', created_at: '2026-01-01T00:00:00Z' }]),
  }));
  await page.route('**/api/v1/orders', async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    const request = route.request().postDataJSON();
    expect(request.customer_id).toBe(7);
    expect(request.items).toEqual([{ product_id: 3, quantity: 2 }]);
    return route.fulfill({
      status: 201,
      contentType: 'application/json',
      body: JSON.stringify({
        id: 13,
        customer_id: 7,
        status: 'pending',
        total_amount: 50,
        discount_percent: 0,
        refunded_amount: 0,
        inventory_reserved: true,
        idempotency_key: request.idempotency_key,
        items: [{ id: 13, product_id: 3, product_name: 'Demo Keyboard', sku: 'SKU-003', quantity: 2, unit_price: 25, line_total: 50 }],
        notes: request.notes ?? null,
        is_stuck: false,
        stuck_reason: null,
        created_at: '2026-12-18T12:00:00Z',
      }),
    });
  });

  await page.goto('/dashboard');
  await page.getByRole('button', { name: 'New order' }).click();
  await expect(page.getByRole('heading', { name: 'Create a new order' })).toBeVisible();
  await page.getByLabel('Customer').selectOption('7');
  await page.getByLabel('Product 1').selectOption('3');
  await page.getByLabel('Quantity').fill('2');
  await page.getByRole('button', { name: 'Create order', exact: true }).click();

  await expect(page.getByRole('status')).toContainText('Order #13 was created');
  await expect(page.getByRole('row').filter({ hasText: '#13' })).toBeVisible();
});



test('Agent Flow navigation opens recent runs instead of an empty trace', async ({ page }) => {
  await mockApi(page);
  await page.goto('/agent-flow');
  await expect(page.getByRole('heading', { name: 'Recent agent runs' })).toBeVisible();
  await expect(page.getByText('Cancel order #12')).toBeVisible();
  await page.screenshot({ path: 'screenshots/agent-runs.png', fullPage: true });
  await page.getByRole('link', { name: 'View trace' }).click();
  await expect(page).toHaveURL(/agent-flow\?task=demo-task-0001/);
  await expect(page.getByRole('heading', { name: 'Agent execution trace' })).toBeVisible();
});

test('agent approval workflow is visible end to end', async ({ page }) => {
  await mockApi(page);
  await page.goto('/dashboard?order=12');
  await expect(page.getByText(/investigation workbench/i)).toBeVisible();
  await page.getByRole('button', { name: 'Run investigation' }).click();
  await expect(page).toHaveURL(/agent-flow\?task=demo-task-0001/);
  await expect(page.getByRole('heading', { name: 'Agent execution trace' })).toBeVisible();
  await expect(page.getByText('Policy evidence for this approval')).toBeVisible();
  await expect(page.getByTestId('rf__node-step_2_approval').getByText('Cancellation policy · aegis')).toBeVisible();
  await page.screenshot({ path: 'screenshots/agent-flow.png', fullPage: true });
  await page.getByRole('link', { name: /Review pending approval/ }).click();
  await expect(page.getByRole('heading', { name: 'Approval inbox' })).toBeVisible();
  await expect(page.getByText('cancel_order')).toBeVisible();
  await page.screenshot({ path: 'screenshots/approvals.png', fullPage: true });
  await page.getByLabel(/Decision reason/).fill('Verified with customer');
  await page.getByRole('button', { name: 'Approve and resume' }).click();
  await expect(page.getByText('Decision history')).toBeVisible();
  await expect(page.getByText('Verified with customer')).toBeVisible();
});

test('mobile dashboard and order queue remain usable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockApi(page);
  await page.goto('/');
  await expect(page.getByRole('heading', { name: /Order operations, under control/ })).toBeVisible();
  await expect(page.getByText('Exception queue')).toBeVisible();
  await page.screenshot({ path: 'screenshots/mobile-dashboard.png', fullPage: true });

  // The order queue swaps its wide desktop table for readable touch-sized cards.
  await page.goto('/dashboard?order=12');
  await expect(page.getByText('Investigation workbench')).toBeVisible();
  await expect(page.locator('.nexus-mobile-order').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run investigation' })).toBeVisible();
  await page.screenshot({ path: 'screenshots/mobile-order-queue.png', fullPage: true });
});


test('operator cannot access the administrator approval inbox', async ({ page }) => {
  await mockApi(page, true, 'operator');
  await page.goto('/approvals');
  await expect(page.getByRole('heading', { name: 'Administrator access required' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Approval inbox' })).toHaveCount(0);
});

test('viewer is read-only and cannot invoke agent actions', async ({ page }) => {
  await mockApi(page, true, 'viewer');
  await page.goto('/dashboard?order=12');
  await expect(page.getByText(/investigation workbench/i)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Run investigation' })).toBeDisabled();
  await expect(page.getByText('Viewer role is read-only.')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Approvals' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'New order' })).toHaveCount(0);
});

test('case study presents architecture and returns signed-in users to the command center', async ({ page }) => {
  await mockApi(page);
  await page.goto('/case-study');
  await expect(page.getByRole('heading', { name: /Nexus OMS: automation/i })).toBeVisible();
  await expect(page.getByRole('img', { name: /system architecture/i })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to command center' })).toHaveCount(2);
  await page.screenshot({ path: 'screenshots/case-study.png', fullPage: true });
});


test('administrator can inspect and test knowledge integrations', async ({ page }) => {
  await mockApi(page);
  await page.route('**/api/v1/integrations/providers', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      api_docs_path: '/docs',
      providers: [
        { id: 'aegis', name: 'Aegis', status: 'configured', base_url: 'http://aegis-backend:8000', resource_label: 'workspace', api_docs_path: '/docs', scope: 'knowledge:search' },
        { id: 'agentic-rag', name: 'Agentic-RAG', status: 'needs_configuration', base_url: 'http://rag-backend:8000', resource_label: 'organization', api_docs_path: '/docs', scope: 'knowledge:search' },
      ],
    }),
  }));
  await page.route('**/api/v1/integrations/providers/aegis/test', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ provider: 'aegis', status: 'connected', message: 'Service credentials and knowledge endpoint are reachable.', citation_count: 1 }),
  }));
  await page.route('**/api/v1/integrations/knowledge/search', (route) => route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      query: 'What is the cancellation and refund procedure?',
      status: 'connected',
      insufficient_evidence: false,
      providers: [
        { provider: 'aegis', status: 'connected', citations: [] },
        { provider: 'agentic-rag', status: 'not_configured', citations: [], error: 'Configure Agentic-RAG' },
      ],
      citations: [{
        provider: 'aegis',
        document_id: 'doc-1',
        document_name: 'cancellation-policy.txt',
        chunk_index: 2,
        excerpt: 'Refunds are allowed after delivery confirmation.',
        score: 0.83,
        score_type: 'tfidf_cosine',
      }],
    }),
  }));

  await page.goto('/integrations');
  await expect(page.getByRole('heading', { name: 'Integrations' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Aegis' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Agentic-RAG' })).toBeVisible();

  await page.getByRole('button', { name: 'Test connection' }).first().click();
  await expect(page.getByText(/Retrieved 1 citation/)).toBeVisible();

  await page.getByRole('button', { name: 'Search providers' }).click();
  await expect(page.getByRole('heading', { name: 'Retrieved evidence' })).toBeVisible();
  await expect(page.getByText('cancellation-policy.txt')).toBeVisible();
  await expect(page.getByText('Refunds are allowed after delivery confirmation.')).toBeVisible();
  await expect(page.getByText(/TF-IDF cosine/)).toBeVisible();
  await page.screenshot({ path: 'screenshots/integrations.png', fullPage: true });
});
