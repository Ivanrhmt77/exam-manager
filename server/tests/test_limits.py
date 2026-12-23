from app import limits
from app.users.models import UserRole
from tests.test_academic import COURSE, assign, course


def post(client, headers, path, body):
    return client.post(f"/api/v1/{path}", headers=headers, json=body)


def test_text_inputs_over_limit_are_rejected(client, admin_headers, study_program):
    student = {"email": "panjang@pens.ac.id", "role": "student", "nrp": "1", "study_program_id": str(study_program.id)}
    assert post(client, admin_headers, "users", {**student, "name": "x" * (limits.PERSON_NAME + 1)}).status_code == 422
    assert post(client, admin_headers, "users", {**student, "name": "Ani", "nrp": "1" * (limits.IDENTIFIER + 1)}).status_code == 422
    assert post(client, admin_headers, "users", {**student, "name": "x" * limits.PERSON_NAME}).status_code == 201

    assert post(client, admin_headers, "courses", {**COURSE, "code": "x" * (limits.CODE + 1)}).status_code == 422
    assert post(client, admin_headers, "courses", {**COURSE, "description": "x" * (limits.DESCRIPTION + 1)}).status_code == 422
    login = {"email": "admin@pens.ac.id", "password": "x" * (limits.PASSWORD + 1)}
    assert post(client, {}, "auth/login", login).status_code == 422


def test_imports_skip_rows_over_limit(client, admin_headers, make_user, study_program, course):
    rows = [
        {"line": 2, "name": "x" * (limits.PERSON_NAME + 1), "email": "a.limit@pens.ac.id", "number": "9200000001"},
        {"line": 3, "name": "Budi", "email": "b.limit@pens.ac.id", "number": "9" * (limits.IDENTIFIER + 1)},
    ]
    rows = [{**row, "study_program": study_program.label} for row in rows]
    res = post(client, admin_headers, "users/import", {"role": "student", "rows": rows})
    assert [item["reason"] for item in res.json()["skipped"]] == ["too_long", "too_long"]

    course_row = {"line": 2, "code": "IF-900", "name": "x" * (limits.NAME + 1), "credits": "2", "category": "MW", "delivery_type": "theoretical"}
    res = post(client, admin_headers, "courses/import", {"rows": [course_row]})
    assert res.json()["skipped"] == [{"line": 2, "reason": "too_long"}]

    lecturer = make_user(UserRole.LECTURER)
    assign(client, admin_headers, course["id"], str(lecturer.id))
    class_row = {"line": 2, "course_code": COURSE["code"], "nip": lecturer.nip, "room": "x" * (limits.ROOM + 1)}
    res = post(client, admin_headers, "classes/import", {"rows": [class_row]})
    assert res.json()["skipped"] == [{"line": 2, "reason": "too_long"}]
    assert post(client, admin_headers, "classes/import", {"rows": [{**class_row, "room": "x" * 1001}]}).status_code == 422
