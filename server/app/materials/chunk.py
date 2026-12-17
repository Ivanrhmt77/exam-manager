import re

from app.materials.figures import FIGURE_PREFIX

CHUNK_SIZE = 350

CHUNK_OVERLAP_TOKENS = 50
CHARS_PER_TOKEN = 4
SENTENCE_END = re.compile(r"(?<=[.!?])\s+")


def blocks_of(text):
    block = []
    for line in text.split("\n"):
        if line.startswith(FIGURE_PREFIX):
            if block:
                yield False, "\n".join(block)
                block = []
            yield True, line
        else:
            block.append(line)
    if block:
        yield False, "\n".join(block)


def split_text(text, limit):
    buffer = ""
    for line in text.split("\n"):
        for k, part in enumerate(SENTENCE_END.split(line)):
            if buffer and len(buffer) + len(part) + 1 > limit:
                yield buffer
                buffer = part
            else:
                buffer = f"{buffer}{' ' if k else chr(10)}{part}" if buffer else part
    if buffer:
        yield buffer


def units_of(elements, limit):
    for element in elements:
        for is_figure, block in blocks_of(element["text"]):
            if len(block) <= limit:
                yield element, block, is_figure
            elif is_figure:
                body = block[len(FIGURE_PREFIX):].strip()
                for k, part in enumerate(split_text(body, limit - 40)):
                    yield element, f"{FIGURE_PREFIX if k == 0 else '[Deskripsi gambar, lanjutan]'} {part}", True
            else:
                for part in split_text(block, limit):
                    yield element, part, False


def overlap_tail(units, overlap):
    if not overlap or not units or units[-1][1]:
        return ""
    taken = []
    for sentence in reversed([p for p in SENTENCE_END.split(units[-1][0].replace("\n", " ")) if p.strip()]):
        if len(" ".join([sentence] + taken)) > overlap:
            break
        taken.insert(0, sentence)
    return " ".join(taken)


def chunk_segment(elements, segment, size):
    limit, overlap = size * CHARS_PER_TOKEN, CHUNK_OVERLAP_TOKENS * CHARS_PER_TOKEN
    members = elements[segment["start_element_index"]: segment["end_element_index"] + 1]
    chunks, parts, units, used, tail = [], [], [], [], ""

    def emit():
        chunks.append({"content": "\n".join(parts), "overlap": len(tail), "elements": [e["i"] for e in used]})

    for element, unit, is_figure in units_of(members, limit):
        if used and len("\n".join(parts)) + len(unit) + 1 > limit:
            emit()
            tail = overlap_tail(units, overlap)
            parts, units, used = ([tail] if tail else []), [], []
        parts.append(unit)
        units.append((unit, is_figure))
        if not used or used[-1] is not element:
            used.append(element)
    if used:
        emit()
    if len(chunks) > 1 and len(chunks[-1]["content"]) < 0.3 * limit:
        last = chunks.pop()
        chunks[-1]["content"] += "\n" + last["content"][last["overlap"]:].lstrip("\n")
        chunks[-1]["elements"] += last["elements"]
    return [{
        "segment_position": segment["position"],
        "content": c["content"],
        "page_number": elements[c["elements"][0]]["page"],
        "token_estimate": -(-len(c["content"]) // CHARS_PER_TOKEN),
        "start_element_index": min(c["elements"]),
        "end_element_index": max(c["elements"]),
    } for c in chunks]


def chunk_segments(elements, segments, size=CHUNK_SIZE):
    chunks = [chunk for segment in segments for chunk in chunk_segment(elements, segment, size)]
    return [{"position": n, **chunk} for n, chunk in enumerate(chunks, 1)]
