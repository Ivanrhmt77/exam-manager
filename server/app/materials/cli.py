import argparse
import json
from pathlib import Path

from app import llm
from app.materials.chunk import CHUNK_SIZE, chunk_segments
from app.materials.extract import extract, preprocess
from app.materials.figures import describe_figures, figure_candidates, with_figures
from app.materials.segment import SegmentationError, align_segments, segment


def process(path, manual_topics=None, figures=True, chunk_size=CHUNK_SIZE):
    raw = extract(path)
    clean, removed = preprocess(raw)
    result = segment(clean, manual_topics)
    elements, segments, warnings = clean["elements"], result["segments"], []
    figure_info = {"candidates": [], "described": [], "llm_calls": 0}
    if figures and raw["format"] != "txt":
        figure_info["candidates"] = figure_candidates(raw, clean, removed)
    if figure_info["candidates"]:
        try:
            descriptions, stats = describe_figures(path, raw, figure_info["candidates"])
            figure_info.update(described=sorted(descriptions), llm_calls=stats["llm_calls"])
            if descriptions:
                described, _ = preprocess(with_figures(raw, descriptions))
                segments = align_segments(segments, elements, described["elements"])
                elements = described["elements"]
        except (llm.LLMError, SegmentationError) as exc:
            warnings.append(f"deskripsi gambar dilewati: {exc}")
    return {
        "raw": raw,
        "clean": dict(clean, elements=elements),
        "removed": removed,
        "segmentation": {**result, "segments": segments, "figures": figure_info, "warnings": warnings},
        "chunks": chunk_segments(elements, segments, chunk_size),
    }


def save_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")


def main(argv=None):
    parser = argparse.ArgumentParser(prog="python -m app.materials.cli")
    parser.add_argument("file", type=Path)
    parser.add_argument("--manual", help="daftar nama topik dipisah titik koma")
    parser.add_argument("--no-figures", action="store_true")
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args(argv)
    manual = [name.strip() for name in args.manual.split(";") if name.strip()] if args.manual else None
    result = process(args.file, manual, figures=not args.no_figures)
    out = args.out
    out.mkdir(parents=True, exist_ok=True)
    save_json(out / "elements.json", {**result["clean"], "removed": result["removed"]})
    save_json(out / "segments.json", result["segmentation"])
    save_json(out / "chunks.json", result["chunks"])
    seg = result["segmentation"]
    print(f"mode: {seg['mode']} | topik: {len(seg['segments'])} | elemen: {len(result['clean']['elements'])} | chunk: {len(result['chunks'])}")
    for s in seg["segments"]:
        print(f"  {s['position']}. {s['topic_name']} (h{s['start_page']}-h{s['end_page']}, {s['n_elements']} elemen)")
    for warning in seg.get("notes", []) + seg["warnings"]:
        print(f"  catatan: {warning}")
    print(f"keluaran: {out}")


if __name__ == "__main__":
    main()
