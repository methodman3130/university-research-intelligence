from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "UC Research Opportunities Hub"
    app_env: str = "development"
    secret_key: str = "change-this-secret"

    # MongoDB Atlas connection. Set MONGODB_URI (and optionally
    # MONGODB_DB_NAME) in the environment / .env file. The database and
    # its collections/indexes are created automatically on first run —
    # there is no schema migration step to run by hand.
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_db_name: str = "research_intelligence"

    cors_origins: str = "http://localhost:5173"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440  # 24h
    google_client_id: str = ""

    # Password reset email. With resend_api_key unset, /api/auth/password/
    # forgot still works end-to-end in development (the link comes back in
    # the response so the flow is testable with no email account), but in
    # production it only logs the link server-side instead — see
    # mail_service.py and docs/AUTH.md for why.
    resend_api_key: str = ""
    mail_from: str = "UC Research Opportunities Hub <onboarding@resend.dev>"
    # Used to build the link in the reset email. Deliberately a setting,
    # never read from the request's Host header — a caller who could set
    # that header would otherwise be able to point reset links at a site
    # of their choosing and harvest tokens when a user clicked one.
    web_base_url: str = "http://localhost:5173"

    model_config = SettingsConfigDict(env_file="../.env", extra="ignore")


settings = Settings()
