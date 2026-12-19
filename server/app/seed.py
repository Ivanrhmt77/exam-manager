import argparse
import random
from datetime import time

from sqlalchemy import select

from app.academic.models import (
    Class,
    ClassStudent,
    Course,
    CourseCategory,
    CourseDeliveryType,
    Term,
    UserCourse,
    class_label,
)
from app.database import SessionLocal
from app.security import hash_password
from app.users.models import User, UserRole

random.seed(42)

DEFAULT_PASSWORD = "password123"
LECTURER_COUNT = 5
STUDENT_COUNT = 30

FIRST_NAMES = [
    "Bagas", "Citra", "Dwi", "Eka", "Fitri", "Galih", "Hana", "Irfan", "Jihan", "Kevin",
    "Laras", "Miko", "Naila", "Osman", "Putra", "Qonita", "Rangga", "Sasa", "Teguh", "Umar",
    "Vania", "Wahyu", "Xena", "Yusuf", "Zahra", "Arka", "Bela", "Candra", "Dila", "Erlan",
]
LAST_NAMES = [
    "Pratama", "Wijaya", "Saputra", "Kusuma", "Hidayat", "Nugraha", "Setiawan", "Utomo", "Permana",
    "Handoko", "Firmansyah", "Anggara", "Purnomo", "Santoso", "Widodo", "Kurniawan", "Susanto", "Ramadhan",
]

COURSES = [
    ("IF-101", "Pemrograman Web", "Dasar pengembangan aplikasi web.", 3,
     CourseCategory.MPI, CourseDeliveryType.THEORETICAL),
    ("IF-102", "Struktur Data", "Struktur data dasar dan penerapannya.", 3,
     CourseCategory.MPI, CourseDeliveryType.THEORETICAL),
    ("SD-201", "Workshop Data Mining", "Teknik ekstraksi pola dari data besar.", 3,
     CourseCategory.MPP, CourseDeliveryType.WORKSHOP),
    ("SD-202", "Workshop Machine Learning", "Algoritma pembelajaran mesin.", 3,
     CourseCategory.MPP, CourseDeliveryType.WORKSHOP),
    ("SD-203", "Workshop Neuro Computing", "Jaringan saraf tiruan dan penerapannya.", 3,
     CourseCategory.MPP, CourseDeliveryType.WORKSHOP),
    ("SD-204", "Kecerdasan Buatan", "Konsep dasar AI dan penerapannya.", 3,
     CourseCategory.MW, CourseDeliveryType.THEORETICAL),
    ("IF-103", "Praktikum Basis Data", "Perancangan dan pengelolaan basis data.", 2,
     CourseCategory.MPI, CourseDeliveryType.PRACTICUM),
    ("IF-104", "Jaringan Komputer", "Dasar-dasar jaringan komputer.", 2,
     CourseCategory.MPK, CourseDeliveryType.THEORETICAL),
]

DAYS = ["Senin", "Selasa", "Rabu", "Kamis", "Jumat"]
TIME_SLOTS = [
    (time(7, 0), time(9, 30)),
    (time(9, 30), time(12, 0)),
    (time(13, 0), time(15, 30)),
    (time(15, 30), time(18, 0)),
]
ROOMS = ["TC-301", "TC-302", "TC-303", "SDT-101", "SDT-102", "Lab Jaringan"]


def random_name(used: set[str]) -> str:
    while True:
        name = f"{random.choice(FIRST_NAMES)} {random.choice(LAST_NAMES)}"
        if name not in used:
            used.add(name)
            return name


def get_or_create(session, model, lookup: dict, defaults: dict | None = None):
    instance = session.scalars(select(model).filter_by(**lookup)).first()
    if instance is None:
        instance = model(**lookup, **(defaults or {}))
        session.add(instance)
        session.flush()
    return instance


def all_of(session, model, **filters) -> list:
    return list(session.scalars(select(model).filter_by(**filters)))


def seed_users(session) -> None:
    hashed = hash_password(DEFAULT_PASSWORD)
    used_names: set[str] = set()
    get_or_create(
        session,
        User,
        {"email": "admin@pens.ac.id"},
        {"hashed_password": hashed, "role": UserRole.ADMIN, "name": "Admin Exam Manager", "must_change_password": False},
    )
    for i in range(1, LECTURER_COUNT + 1):
        get_or_create(
            session,
            User,
            {"email": f"dosen{i}@pens.ac.id"},
            {"hashed_password": hashed, "role": UserRole.LECTURER, "name": random_name(used_names),
             "nip": f"19800101{2005 + i}01100{i}"},
        )
    for i in range(1, STUDENT_COUNT + 1):
        get_or_create(
            session,
            User,
            {"email": f"mahasiswa{i}@pens.ac.id"},
            {"hashed_password": hashed, "role": UserRole.STUDENT, "name": random_name(used_names),
             "nrp": f"31236000{i:02d}"},
        )
    print(f"Users seeded: 1 admin, {LECTURER_COUNT} lecturers, {STUDENT_COUNT} students")


def seed_courses(session) -> None:
    for code, name, description, credits, category, delivery_type in COURSES:
        get_or_create(
            session,
            Course,
            {"code": code},
            {"name": name, "description": description, "credits": credits, "category": category,
             "delivery_type": delivery_type},
        )
    print(f"Courses seeded: {len(COURSES)} courses")


def seed_user_courses(session) -> None:
    lecturers = all_of(session, User, role=UserRole.LECTURER)
    courses = all_of(session, Course)
    if not lecturers or not courses:
        print("UserCourses skipped: seed users & courses first")
        return
    for i, course in enumerate(courses):
        lecturer = lecturers[i % len(lecturers)]
        get_or_create(session, UserCourse, {"user_id": lecturer.id, "course_id": course.id})
    print(f"UserCourses seeded: {len(courses)} lecturer-course assignments")


def seed_classes(session) -> None:
    user_courses = all_of(session, UserCourse)
    if not user_courses:
        print("Classes skipped: seed user_courses first")
        return
    slot = 0
    for i, user_course in enumerate(user_courses):
        term = Term.ODD if i % 2 == 0 else Term.EVEN
        for class_index in range(2 if i < 3 else 1):
            start_time, end_time = TIME_SLOTS[slot % len(TIME_SLOTS)]
            get_or_create(
                session,
                Class,
                {"user_course_id": user_course.id, "class_index": class_index},
                {
                    "name": f"{user_course.course.name} - Class {class_label(class_index)}",
                    "academic_year": 2026,
                    "term": term,
                    "schedule_day": DAYS[slot % len(DAYS)],
                    "schedule_start_time": start_time,
                    "schedule_end_time": end_time,
                    "room": ROOMS[slot % len(ROOMS)],
                },
            )
            slot += 1
    print(f"Classes seeded: {slot} classes")


def seed_class_students(session) -> None:
    classes = all_of(session, Class)
    students = all_of(session, User, role=UserRole.STUDENT)
    if not classes or not students:
        print("ClassStudents skipped: seed classes & users first")
        return
    per_class = max(1, len(students) // len(classes))
    index = 0
    for cls in classes:
        for _ in range(per_class):
            student = students[index % len(students)]
            index += 1
            get_or_create(session, ClassStudent, {"class_id": cls.id, "user_id": student.id})
    print(f"ClassStudents seeded: {index} enrollments")


SEEDERS = {
    "users": seed_users,
    "courses": seed_courses,
    "user_courses": seed_user_courses,
    "classes": seed_classes,
    "class_students": seed_class_students,
}


def seed(only: list[str] | None = None) -> None:
    targets = only or list(SEEDERS)
    session = SessionLocal()
    try:
        for target in targets:
            SEEDERS[target](session)
        session.commit()
        print(f"Seed completed for: {', '.join(targets)}")
        if "users" in targets:
            print(f"Default password for all dummy accounts: {DEFAULT_PASSWORD}")
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed dummy data for local development.")
    parser.add_argument(
        "--only",
        nargs="+",
        choices=list(SEEDERS),
        help="Seed only the specified table(s). If omitted, seeds everything.",
    )
    seed(only=parser.parse_args().only)
