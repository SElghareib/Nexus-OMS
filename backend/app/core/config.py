"""
Core configuration for Nexus OMS Backend.
Loads environment variables and provides typed settings.
"""
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables."""
    
    # Application
    APP_NAME: str = "Nexus OMS"
    APP_VERSION: str = "0.4.0"
    DEBUG: bool = False
    ENVIRONMENT: str = "development"
    LOG_LEVEL: str = "INFO"
    
    # Database
    DATABASE_URL: str = "postgresql+asyncpg://nexus:nexus_password@nexus-db:5432/nexus_oms"
    
    # Redis
    REDIS_URL: str = "redis://nexus-redis:6379/0"
    
    # Agent Core (Project 1)
    AGENT_CORE_URL: str = "http://host.docker.internal:8000"
    
    # Security
    SECRET_KEY: str = "your-secret-key-change-in-production"
    SERVICE_TOKEN_SIGNING_KEY: str = ""
    SERVICE_CLIENTS_JSON: str = "{}"
    SERVICE_TOKEN_TTL_SECONDS: int = Field(default=900, ge=60, le=3600)
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    COOKIE_SECURE: bool = False

    # Demo identities (change these outside local development)
    DEMO_ADMIN_PASSWORD: str = "NexusAdmin123!"
    DEMO_OPERATOR_PASSWORD: str = "NexusOperator123!"
    DEMO_VIEWER_PASSWORD: str = "NexusViewer123!"
    
    # Outbound knowledge connectors. Secrets stay in the backend environment.
    AEGIS_BASE_URL: str = "http://host.docker.internal:8002"
    AEGIS_CLIENT_ID: str = "nexus-oms"
    AEGIS_CLIENT_SECRET: str = ""
    AEGIS_WORKSPACE_ID: int = 0
    AGENTIC_RAG_BASE_URL: str = "http://host.docker.internal:8003"
    AGENTIC_RAG_CLIENT_ID: str = "nexus-oms"
    AGENTIC_RAG_CLIENT_SECRET: str = ""
    AGENTIC_RAG_ORGANIZATION_ID: str = ""

    # API
    BACKEND_HOST: str = "0.0.0.0"
    BACKEND_PORT: int = 8001
    
    model_config = SettingsConfigDict(env_file=".env", case_sensitive=True)


settings = Settings()
