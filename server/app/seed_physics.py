from datetime import time

from app.academic.models import (
    Class,
    ClassStudent,
    Course,
    CourseCategory,
    CourseDeliveryType,
    Department,
    StudyProgram,
    StudyProgramLevel,
    UserCourse,
    class_label,
)
from app.academic.period import current_period
from app.database import SessionLocal
from app.security import hash_password
from app.seed import DEFAULT_PASSWORD, get_or_create
from app.users.models import User, UserRole

ADMIN = ("admin@pens.ac.id", "Admin Exam Manager")
LECTURER = ("dosen1@pens.ac.id", "Dr. Rina Kartikasari, S.Si., M.T.", "198503122010122003")
STUDENTS = [
    ("Andi Prasetyo", "3124600001"),
    ("Bunga Lestari", "3124600002"),
    ("Dimas Arya Saputra", "3124600003"),
    ("Fajar Nugroho", "3124600004"),
    ("Intan Permatasari", "3124600005"),
    ("Kevin Ardiansyah", "3124600006"),
    ("Nadia Putri Ayu", "3124600007"),
    ("Rizky Maulana", "3124600008"),
    ("Salsa Aulia Rahma", "3124600009"),
    ("Yoga Pratama", "3124600010"),
]
COURSE = {
    "code": "FIS-101",
    "name": "Fisika",
    "description": "Mekanika, gerak, gaya, energi, dan momentum.",
    "credits": 3,
    "category": CourseCategory.MPK,
    "delivery_type": CourseDeliveryType.THEORETICAL,
}
DEPARTMENT = ("DTIK", "Departemen Teknik Informatika dan Komputer")
PROGRAMS = [
    (StudyProgramLevel.D3, "Teknik Informatika"),
    (StudyProgramLevel.STR, "Teknik Informatika"),
    (StudyProgramLevel.STR, "Teknik Komputer"),
    (StudyProgramLevel.STR, "Sains Data Terapan"),
]
CLASSES = [
    ("Senin", time(8, 0), time(10, 30), "TC-301"),
    ("Rabu", time(13, 0), time(15, 30), "TC-302"),
]
STUDENT_PROGRAMS = [1, 1, 1, 1, 1, 3, 3, 3, 1, 1]


def seed() -> None:
    session = SessionLocal()
    try:
        hashed = hash_password(DEFAULT_PASSWORD)
        department = get_or_create(session, Department, {"code": DEPARTMENT[0]}, {"name": DEPARTMENT[1]})
        programs = [
            get_or_create(session, StudyProgram, {"level": level, "name": name}, {"department_id": department.id})
            for level, name in PROGRAMS
        ]
        per_class = len(STUDENTS) // len(CLASSES)
        get_or_create(
            session,
            User,
            {"email": ADMIN[0]},
            {"hashed_password": hashed, "role": UserRole.ADMIN, "name": ADMIN[1],
             "must_change_password": False},
        )
        lecturer = get_or_create(
            session,
            User,
            {"email": LECTURER[0]},
            {"hashed_password": hashed, "role": UserRole.LECTURER, "name": LECTURER[1],
             "nip": LECTURER[2], "department_id": department.id, "must_change_password": False},
        )
        students = [
            get_or_create(
                session,
                User,
                {"email": f"mahasiswa{i}@pens.ac.id"},
                {"hashed_password": hashed, "role": UserRole.STUDENT, "name": name, "nrp": nrp,
                 "study_program_id": programs[STUDENT_PROGRAMS[i - 1]].id,
                 "must_change_password": False},
            )
            for i, (name, nrp) in enumerate(STUDENTS, start=1)
        ]
        course = get_or_create(
            session, Course, {"code": COURSE["code"]},
            {k: v for k, v in COURSE.items() if k != "code"},
        )
        user_course = get_or_create(
            session, UserCourse, {"user_id": lecturer.id, "course_id": course.id}
        )
        academic_year, term = current_period(session)
        for class_index, (day, start, end, room) in enumerate(CLASSES):
            cls = get_or_create(
                session,
                Class,
                {"user_course_id": user_course.id, "academic_year": academic_year, "term": term,
                 "class_index": class_index},
                {"name": f"{course.name} - Class {class_label(class_index)}",
                 "schedule_day": day, "schedule_start_time": start, "schedule_end_time": end,
                 "room": room},
            )
            for student in students[class_index * per_class:(class_index + 1) * per_class]:
                get_or_create(session, ClassStudent, {"class_id": cls.id, "user_id": student.id})
        session.commit()
        print(f"Departemen: {department.code}, prodi: " + ", ".join(p.label for p in programs))
        print(f"Periode: {academic_year} {term.value}")
        print(f"Admin     : {ADMIN[0]}")
        print(f"Dosen     : {LECTURER[0]}")
        for class_index in range(len(CLASSES)):
            group = students[class_index * per_class:(class_index + 1) * per_class]
            print(f"Kelas {class_label(class_index)}   : " + ", ".join(s.email for s in group))
        print(f"Password semua akun: {DEFAULT_PASSWORD}")
    except Exception:
        session.rollback()
        raise
    finally:
        session.close()


if __name__ == "__main__":
    seed()
