"""Independent reference text. Reads a Tanzil-format file: `surah|ayah|text` per line, `#` comments."""
from functools import lru_cache


@lru_cache(maxsize=1)
def load_file(path: str) -> dict[tuple[int, int], str]:
    out: dict[tuple[int, int], str] = {}
    with open(path, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if not line or line.startswith("#"):
                continue
            parts = line.split("|", 2)
            if len(parts) == 3 and parts[0].isdigit() and parts[1].isdigit():
                out[(int(parts[0]), int(parts[1]))] = parts[2]
    return out


def passage_from_file(path: str, surah: int, start: int, end: int) -> dict[int, str] | None:
    data = load_file(path)
    result = {a: data[(surah, a)] for a in range(start, end + 1) if (surah, a) in data}
    return result if len(result) == end - start + 1 else None
