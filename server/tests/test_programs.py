from app.users.models import UserRole


def post(client, headers, path, body):
    return client.post(f"/api/v1/{path}", headers=headers, json=body)


def test_department_and_study_program_crud(client, admin_headers):
    department = post(client, admin_headers, "departments", {"code": " DTIK ", "name": "Departemen Teknik Informatika dan Komputer"})
    assert department.status_code == 201
    department = department.json()
    assert (department["code"], department["study_program_count"]) == ("DTIK", 0)
    assert post(client, admin_headers, "departments", {"code": "DTIK", "name": "Lain"}).status_code == 409
    assert post(client, admin_headers, "departments", {"code": " ", "name": "Kosong"}).status_code == 422

    body = {"department_id": department["id"], "level": "d3", "name": "Teknik Informatika"}
    program = post(client, admin_headers, "study-programs", body).json()
    assert (program["label"], program["department"]["code"]) == ("D3 Teknik Informatika", "DTIK")
    assert program["student_count"] == 0
    assert post(client, admin_headers, "study-programs", body).status_code == 409
    assert post(client, admin_headers, "study-programs", {**body, "level": "mtr"}).status_code == 422
    assert post(client, admin_headers, "study-programs", {**body, "level": "str"}).status_code == 201

    updated = client.put(
        f"/api/v1/study-programs/{program['id']}", headers=admin_headers, json={**body, "level": "lj"}
    ).json()
    assert updated["label"] == "LJ Teknik Informatika"
    listed = client.get("/api/v1/departments", headers=admin_headers).json()
    assert [item["study_program_count"] for item in listed] == [2]

    assert client.delete(f"/api/v1/departments/{department['id']}", headers=admin_headers).status_code == 409
    assert client.delete(f"/api/v1/study-programs/{program['id']}", headers=admin_headers).status_code == 204


def test_study_program_in_use_cannot_be_deleted(client, admin_headers, make_user, study_program):
    make_user(UserRole.STUDENT, study_program_id=study_program.id)
    listed = client.get("/api/v1/study-programs", headers=admin_headers).json()
    assert listed[0]["student_count"] == 1
    assert client.delete(f"/api/v1/study-programs/{study_program.id}", headers=admin_headers).status_code == 409


def test_update_user_units(client, admin_headers, make_user, study_program):
    student, lecturer = make_user(UserRole.STUDENT), make_user(UserRole.LECTURER)
    res = client.patch(
        f"/api/v1/users/{student.id}", headers=admin_headers, json={"study_program_id": str(study_program.id)}
    )
    assert res.json()["study_program"]["label"] == "S.Tr. Teknik Informatika"
    res = client.patch(
        f"/api/v1/users/{lecturer.id}",
        headers=admin_headers,
        json={"department_id": str(study_program.department_id), "study_program_id": str(study_program.id)},
    )
    assert res.json()["department"]["code"] == "DTIK" and res.json()["study_program"] is None
    missing = "00000000-0000-0000-0000-000000000000"
    res = client.patch(f"/api/v1/users/{lecturer.id}", headers=admin_headers, json={"department_id": missing})
    assert res.status_code == 400
    res = client.patch(f"/api/v1/users/{student.id}", headers=admin_headers, json={"study_program_id": None})
    assert res.status_code == 422


def test_programs_admin_only(client, auth, make_user):
    headers = auth(make_user(UserRole.LECTURER))
    assert client.get("/api/v1/departments", headers=headers).status_code == 403
    assert client.get("/api/v1/study-programs", headers=headers).status_code == 403
