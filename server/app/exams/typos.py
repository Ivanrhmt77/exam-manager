MAX_TYPOS = 3
CHARS_PER_TYPO = 4
WORD_ORDER_PENALTY = 1


def edit_distance(a: str, b: str) -> int:
    rows = [list(range(len(b) + 1))] + [[i] + [0] * len(b) for i in range(1, len(a) + 1)]
    for i in range(1, len(a) + 1):
        for j in range(1, len(b) + 1):
            rows[i][j] = min(rows[i - 1][j] + 1, rows[i][j - 1] + 1, rows[i - 1][j - 1] + (a[i - 1] != b[j - 1]))
            if i > 1 and j > 1 and a[i - 1] == b[j - 2] and a[i - 2] == b[j - 1]:
                rows[i][j] = min(rows[i][j], rows[i - 2][j - 2] + 1)
    return rows[-1][-1]


def _letters(text: str) -> int:
    return len(text.replace(" ", ""))


def allowed_typos(target: str) -> int:
    if any(char.isdigit() for char in target):
        return 0
    return min(MAX_TYPOS, (_letters(target) - 1) // CHARS_PER_TYPO)


def _sorted_words(text: str) -> str:
    return " ".join(sorted(text.split()))


def typos(given: str, target: str) -> int | None:
    allowed = allowed_typos(target)
    if abs(len(given) - len(target)) > allowed:
        return None
    reordered = edit_distance(_sorted_words(given), _sorted_words(target)) + WORD_ORDER_PENALTY
    distance = min(edit_distance(given, target), reordered)
    return distance if distance <= allowed else None


def typo_count(given: str, targets: list[str]) -> int | None:
    found = [count for target in targets if (count := typos(given, target)) is not None]
    return min(found, default=None)


def contains(text: str, phrase: str) -> bool:
    words = text.split()
    size = len(phrase.split())
    return any(
        typos(" ".join(words[start:start + size]), phrase) is not None for start in range(len(words) - size + 1)
    )
