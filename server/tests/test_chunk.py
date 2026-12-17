from app.materials.chunk import CHARS_PER_TOKEN, CHUNK_SIZE, chunk_segment, chunk_segments


def el(i, text, page=1, kind="text"):
    return {"i": i, "type": kind, "text": text, "page": page}


def seg(position, start, end):
    return {"position": position, "start_element_index": start, "end_element_index": end}


def sentences(prefix, count):
    return " ".join(f"{prefix} kalimat nomor {k} menjelaskan konsep materi kuliah secara singkat." for k in range(count))


def test_chunks_stay_inside_segments_and_number_positions():
    elements = [el(0, "Judul A", kind="title"), el(1, sentences("A", 60)), el(2, "Judul B", 2, "title"), el(3, sentences("B", 5), 2)]
    segments = [seg(1, 0, 1), seg(2, 2, 3)]
    chunks = chunk_segments(elements, segments)
    assert [c["position"] for c in chunks] == list(range(1, len(chunks) + 1))
    for chunk in chunks:
        segment = segments[chunk["segment_position"] - 1]
        assert segment["start_element_index"] <= chunk["start_element_index"] <= chunk["end_element_index"] <= segment["end_element_index"]
    assert chunks[-1]["segment_position"] == 2
    assert chunks[-1]["page_number"] == 2


def test_chunk_size_limit_and_sentence_overlap():
    elements = [el(0, sentences("A", 80))]
    chunks = chunk_segment(elements, seg(1, 0, 0), CHUNK_SIZE)
    assert len(chunks) > 1
    limit = CHUNK_SIZE * CHARS_PER_TOKEN
    assert all(len(c["content"]) <= limit + 50 * CHARS_PER_TOKEN for c in chunks)
    overlap = chunks[1]["content"].split(". ")[0] + "."
    assert overlap in chunks[0]["content"][-50 * CHARS_PER_TOKEN:]
    assert all(c["token_estimate"] == -(-len(c["content"]) // CHARS_PER_TOKEN) for c in chunks)


def test_figure_description_not_split_or_overlapped():
    figure = "[Deskripsi gambar] " + "Diagram alur proses " * 20
    elements = [el(0, sentences("A", 25)), el(1, figure), el(2, sentences("B", 25))]
    chunks = chunk_segment(elements, seg(1, 0, 2), CHUNK_SIZE)
    holders = [c for c in chunks if "[Deskripsi gambar]" in c["content"]]
    assert len(holders) == 1
    assert figure.strip() in holders[0]["content"]
    following = chunks[chunks.index(holders[0]) + 1:]
    assert all(not c["content"].startswith("Diagram") for c in following)


def test_small_last_chunk_merged():
    elements = [el(0, sentences("A", 21)), el(1, "Penutup singkat.")]
    chunks = chunk_segment(elements, seg(1, 0, 1), CHUNK_SIZE)
    assert chunks[-1]["content"].endswith("Penutup singkat.")
    assert all(len(c["content"]) >= 0.3 * CHUNK_SIZE * CHARS_PER_TOKEN for c in chunks)


def test_short_segment_single_chunk():
    elements = [el(0, "Judul", kind="title"), el(1, "Isi pendek.")]
    assert chunk_segment(elements, seg(1, 0, 1), CHUNK_SIZE) == [{
        "segment_position": 1, "content": "Judul\nIsi pendek.", "page_number": 1, "token_estimate": 5,
        "start_element_index": 0, "end_element_index": 1,
    }]
