import logging
from contextlib import asynccontextmanager

from fastapi import APIRouter, FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.academic import assignments, calendar, classes, courses, dashboard, me, programs, student
from app.auth.router import router as auth_router
from app.config import settings
from app.exams import essay, grading
from app.exams.attempts import router as exam_attempts_router
from app.exams.router import router as exams_router
from app.exams.student import router as student_exams_router
from app.exams.sets import router as question_sets_router
from app.generation import run as generation_run
from app.generation.router import router as generation_router
from app.materials import pipeline
from app.materials.router import router as materials_router
from app.questions.router import router as questions_router
from app.topics.router import router as topics_router
from app.users.router import router as users_router

logging.basicConfig(level=logging.INFO)


@asynccontextmanager
async def lifespan(_: FastAPI):
    pipeline.fail_interrupted()
    generation_run.fail_interrupted()
    grading.close_overdue_on_startup()
    essay.fail_interrupted()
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
api_router.include_router(courses.router)
api_router.include_router(assignments.router)
api_router.include_router(programs.router)
api_router.include_router(classes.router)
api_router.include_router(calendar.router)
api_router.include_router(dashboard.router)
api_router.include_router(me.router)
api_router.include_router(calendar.period_router)
api_router.include_router(materials_router)
api_router.include_router(topics_router)
api_router.include_router(questions_router)
api_router.include_router(generation_router)
api_router.include_router(question_sets_router)
api_router.include_router(exams_router)
api_router.include_router(exam_attempts_router)
api_router.include_router(student.router)
api_router.include_router(student_exams_router)
app.include_router(api_router)


@app.get("/health")
def health():
    return {"status": "ok"}
