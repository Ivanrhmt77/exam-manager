from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.academic.router import me_router
from app.academic.router import router as academic_router
from app.auth.router import router as auth_router
from app.config import settings
from app.users.router import router as users_router

app = FastAPI(title=settings.PROJECT_NAME)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(auth_router)
api_router.include_router(users_router)
api_router.include_router(academic_router)
api_router.include_router(me_router)
app.include_router(api_router)


@app.get("/health")
def health():
    return {"status": "ok"}
