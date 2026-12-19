def reject_null(value):
    if value is None:
        raise ValueError("must not be null")
    return value


def blank_to_none(value: str | None) -> str | None:
    if value is None:
        return None
    return value.strip() or None


def non_blank(value: str | None) -> str | None:
    if value is None:
        return None
    value = value.strip()
    if not value:
        raise ValueError("must not be blank")
    return value


def required_text(value: str | None) -> str:
    return non_blank(reject_null(value))
