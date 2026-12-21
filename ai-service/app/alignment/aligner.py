"""Word-level alignment between a reference passage and a speech-recognition transcript."""
from dataclasses import dataclass
from difflib import SequenceMatcher

from .normalize import normalize_word

MATCH_SIM = 0.8   # words at least this similar count as the same word
SUB_SIM = 0.4     # below this a pair is treated as missing + extra, not a substitution
MAX_CELLS = 4_000_000


@dataclass
class RefWord:
    ayah: int
    index: int      # index within the ayah
    text: str       # original, diacritised text
    norm: str


@dataclass
class Op:
    kind: str                 # match | substituted | missing | extra | repeated | order
    ref: RefWord | None
    heard: str | None
    similarity: float = 0.0
    ref_pos: int | None = None   # position in the flat reference
    heard_pos: int | None = None


def similarity(a: str, b: str) -> float:
    if not a or not b:
        return 0.0
    return SequenceMatcher(None, a, b).ratio()


def build_reference(ayah_texts: dict[int, str]) -> list[RefWord]:
    out: list[RefWord] = []
    for ayah in sorted(ayah_texts):
        i = 0
        for tok in ayah_texts[ayah].split():
            n = normalize_word(tok)
            if not n:
                continue  # stop signs and ornaments carry no letters
            out.append(RefWord(ayah, i, tok, n))
            i += 1
    return out


def align(ref: list[RefWord], heard_words: list[str]) -> list[Op]:
    heard = [normalize_word(w) for w in heard_words]
    heard = [h for h in heard if h]
    n, m = len(ref), len(heard)
    if n * m > MAX_CELLS:
        raise ValueError("Passage too long to align reliably. Try a shorter passage.")

    sim = [[similarity(ref[i].norm, heard[j]) for j in range(m)] for i in range(n)]

    def sub_cost(i: int, j: int) -> float:
        s = sim[i][j]
        if s >= MATCH_SIM:
            return (1 - s) * 0.5
        return 1.0 if s >= SUB_SIM else 2.0

    INF = float("inf")
    dp = [[INF] * (m + 1) for _ in range(n + 1)]
    back = [[""] * (m + 1) for _ in range(n + 1)]
    dp[0][0] = 0.0
    for i in range(1, n + 1):
        dp[i][0] = float(i)
        back[i][0] = "D"
    for j in range(1, m + 1):
        dp[0][j] = float(j)
        back[0][j] = "I"
    for i in range(1, n + 1):
        for j in range(1, m + 1):
            best, op = dp[i - 1][j - 1] + sub_cost(i - 1, j - 1), "S"
            if dp[i - 1][j] + 1 < best:
                best, op = dp[i - 1][j] + 1, "D"
            if dp[i][j - 1] + 1 < best:
                best, op = dp[i][j - 1] + 1, "I"
            dp[i][j], back[i][j] = best, op

    ops: list[Op] = []
    i, j = n, m
    while i > 0 or j > 0:
        b = back[i][j]
        if b == "S":
            s = sim[i - 1][j - 1]
            kind = "match" if s >= MATCH_SIM else ("substituted" if s >= SUB_SIM else None)
            if kind:
                ops.append(Op(kind, ref[i - 1], heard[j - 1], s, i - 1, j - 1))
            else:  # equal cost to missing+extra; report both
                ops.append(Op("extra", None, heard[j - 1], 0.0, None, j - 1))
                ops.append(Op("missing", ref[i - 1], None, 0.0, i - 1, None))
            i, j = i - 1, j - 1
        elif b == "D":
            ops.append(Op("missing", ref[i - 1], None, 0.0, i - 1, None))
            i -= 1
        else:
            ops.append(Op("extra", None, heard[j - 1], 0.0, None, j - 1))
            j -= 1
    ops.reverse()
    return _refine(ops)


def _refine(ops: list[Op]) -> list[Op]:
    """Turn some extras into 'repeated' and some missing+extra pairs into 'order'."""
    # repeated: an extra word equal to the matched word right before or after it
    for k, op in enumerate(ops):
        if op.kind != "extra" or op.heard is None:
            continue
        for nb in (k - 1, k + 1):
            if 0 <= nb < len(ops) and ops[nb].kind == "match" and ops[nb].ref is not None:
                if similarity(ops[nb].ref.norm, op.heard) >= MATCH_SIM:  # type: ignore[union-attr]
                    op.kind = "repeated"
                    break
    # order (adjacent swap): two neighbouring substitutions whose words are each other's partner
    for k in range(len(ops) - 1):
        a, b = ops[k], ops[k + 1]
        if a.kind == b.kind == "substituted" and a.ref and b.ref and a.heard and b.heard:
            if similarity(a.ref.norm, b.heard) >= MATCH_SIM and similarity(b.ref.norm, a.heard) >= MATCH_SIM:
                a.kind = b.kind = "order"
    # order: a missing word whose text appears as an extra word within 3 positions
    for k, op in enumerate(ops):
        if op.kind != "missing" or op.ref is None:
            continue
        for d in range(-3, 4):
            q = k + d
            if d != 0 and 0 <= q < len(ops) and ops[q].kind == "extra" and ops[q].heard:
                if similarity(op.ref.norm, ops[q].heard) >= MATCH_SIM:  # type: ignore[arg-type]
                    op.kind = "order"
                    op.heard = ops[q].heard
                    ops[q].kind = "consumed"
                    break
    return [o for o in ops if o.kind != "consumed"]
