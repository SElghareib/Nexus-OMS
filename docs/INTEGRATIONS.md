# Platform integrations

Nexus is the operational system of record. Aegis and Agentic-RAG are knowledge providers; neither receives permission to write orders or make approval decisions.

## Local service addresses

The Compose stacks use non-overlapping host ports so they can run side by side:

| Application | UI | API |
|---|---:|---:|
| Nexus OMS | 3000 | 8001 |
| Aegis | 3001 | 8002 |
| Agentic-RAG | 3002 | 8003 |

Nexus connects to the other local stacks through Docker Desktop's host.docker.internal gateway. In other environments, set the provider base URLs to the private service DNS names or HTTPS endpoints used by that deployment.

## Configure the knowledge providers

Generate three independent random values:

    openssl rand -hex 32
    openssl rand -hex 32
    openssl rand -hex 32

Use the first value as the Aegis client secret, the second as the Agentic-RAG client secret, and the third as the machine-token signing key for Nexus. Generate separate signing keys for Aegis and Agentic-RAG. Do not reuse the human-session SECRET_KEY / API_SECRET_KEY.

### Aegis

In Aegis .env:

    SERVICE_TOKEN_SIGNING_KEY=<aegis-signing-key>
    SERVICE_CLIENTS_JSON='{"nexus-oms":{"secret":"<aegis-client-secret>","scopes":["knowledge:search","integrations:health"],"workspace_ids":[1]}}'

In Nexus .env:

    AEGIS_BASE_URL=http://host.docker.internal:8002
    AEGIS_CLIENT_ID=nexus-oms
    AEGIS_CLIENT_SECRET=<aegis-client-secret>
    AEGIS_WORKSPACE_ID=1

Replace workspace ID 1 with the target Aegis workspace. Retrieve workspace IDs with an authenticated GET /api/v1/workspaces request.

### Agentic-RAG

In Agentic-RAG .env:

    SERVICE_TOKEN_SIGNING_KEY=<rag-signing-key>
    SERVICE_CLIENTS_JSON='{"nexus-oms":{"secret":"<rag-client-secret>","scopes":["knowledge:search","integrations:health"],"organization_ids":["<organization-uuid>"]}}'

In Nexus .env:

    AGENTIC_RAG_BASE_URL=http://host.docker.internal:8003
    AGENTIC_RAG_CLIENT_ID=nexus-oms
    AGENTIC_RAG_CLIENT_SECRET=<rag-client-secret>
    AGENTIC_RAG_ORGANIZATION_ID=<organization-uuid>

Retrieve the organization UUID with an authenticated GET /api/v1/auth/organizations request. The Agentic-RAG machine endpoint only searches documents with organization-wide visibility; it never searches private uploads.

Restart all three APIs after changing their environment:

    docker compose up -d --build

Run that command from each project directory after configuring its own .env. Do not run down -v; these stacks use persistent volumes.

## Nexus integration console

Open http://localhost:3000/integrations as a Nexus administrator.

The page supports:
- safe provider configuration status (no secret values are returned);
- per-provider connection tests;
- a unified knowledge search across both providers;
- normalized citations showing provider, document, chunk, excerpt, and score.

The frontend includes a stable, authenticated API reference at /api-reference. FastAPI's interactive Swagger UI is available at /api-docs in development, and the raw OpenAPI schema is available at /api-openapi.json when the backend exposes OpenAPI. Production can keep interactive schema routes disabled without removing the published integration guide.

## API contract

### Nexus consumes knowledge providers

- POST /api/v1/integrations/token on the provider: OAuth2-style client-credentials exchange.
- POST /api/v1/integrations/knowledge/search on the provider: scoped, read-only retrieval.
- POST /api/v1/integrations/knowledge/search on Nexus: fan-out to configured providers and normalize citations.

### Nexus can also serve approved read-only order integrations

A configured machine client may request orders:read and specific order_ids. The default is an empty allowlist. A service receives all orders only when allow_all_orders: true is deliberately configured. No machine scope grants order writes, approval decisions, or access to the human session cookie.

### Credential lifecycle

- Every provider has its own client secret and its own token-signing key.
- Access tokens are audience-bound and expire after 15 minutes by default.
- Requested scopes must be a subset of the scopes provisioned for that client.
- Workspace, organization, and order allowlists are embedded in the token and rechecked at the resource endpoint.
- Revoke future token issuance by removing the client from SERVICE_CLIENTS_JSON; rotate the matching caller secret at the same time.
- Use HTTPS and a secret manager outside local development.

## Design boundary

Nexus remains the source of truth for transactional order state. Knowledge services return evidence; Nexus decides whether that evidence is sufficient and its own policy engine remains responsible for authorizing any business write. A knowledge-service token cannot approve a refund or cancellation.


## Agent workflow evidence

For refund and cancellation requests, the deterministic Agent Core plan now asks Nexus to:
1. Read the current order from the OMS database.
2. Search the configured Aegis and Agentic-RAG workspaces for relevant operational guidance.
3. Pause at the existing Nexus approval checkpoint before the protected write.

The source passages and provider health are saved in the execution trace and shown on the approval node. A provider timeout or an empty result is displayed as limited evidence; it does not prevent the approval checkpoint from being created. The reviewer must not treat retrieved text as authorization. Nexus domain rules and the administrator's recorded decision remain authoritative.

## Human sign-in

This integration layer provides machine-to-machine authentication, not shared human single sign-on. Users still authenticate independently to each application. A common OIDC identity provider can be introduced later without changing the service-token contract; do not copy human JWT signing keys between these projects.
