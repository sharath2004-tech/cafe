from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = Field(default="sqlite:///./urbancrave.db", validation_alias="CAFE_DATABASE_URL")
    jwt_secret: str = "CHANGE_ME"
    jwt_expire_hours: int = 16
    public_web_url: str = "http://localhost:3000"
    upload_dir: str = "uploads"

    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    wa_verify_token: str = "bunty-verify"
    wa_app_secret: str = ""
    wa_access_token: str = ""
    wa_phone_number_id: str = ""
    wa_confirm_template: str = "order_confirmation"

    gemini_api_key: str = ""
    openai_api_key: str = ""


settings = Settings()
