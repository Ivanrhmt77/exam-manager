import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.academic.router import me_router, period_router
from app.academic.router import router as academic_router
from app.auth.router import router as auth_router
from app.config import settings
from app.materials import pipeline
from app.materials.router import router as materials_router
from app.topics.router import router as topics_router
from app.users.router import router as users_router

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    pipeline.fail_interrupted()
    yield


app = FastAPI(title=settings.PROJECT_NAME, lifespan=lifespan)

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
api_router.include_router(period_router)
api_router.include_router(materials_router)
api_router.include_router(topics_router)
app.include_router(api_router)


@app.get("/health")
def health():
    return {"status": "ok"}
