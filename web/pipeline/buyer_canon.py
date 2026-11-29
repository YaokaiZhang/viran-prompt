"""Canonical buyer keys: merge bkeys that are one organisation under several TED names.

Two bkeys (country|norm_name) are merged when they share a national registration ID (buyer_ids.py, dominant ID of
each bkey, id_kind != OTHER) AND a deterministic rule says they are the same buyer: the same name apart from legal
form, punctuation, word order, acronyms or typos ("infraestruturas de portugal s a" / "... sa", "adif" / "administrador
de infraestructuras ferroviarias", "oulun yliopisto" / "university of oulu"), or a rename: two names whose call
histories hand over from one to the other ("stadt bielefeld amt fur organisation it ..." -> "... amt fur zentrale
leistungen", "ville de paris" -> "ville de paris dfa sda"). Units of one legal entity (departments, districts, a
municipality's schools sharing its NIP) stay separate. The map (bkey -> canonical bkey, the member with most notices)
is built outside the repo from the ID cache and kept in the scratchpad: $BUYER_MAP (default <scratch>/merge/canon_map.parquet).

MERGE_BUYERS=0 switches the merge off. Without the map file it is a no-op (with a printed warning).
"""
import os
from functools import lru_cache

import pandas as pd

DEFAULT_MAP = "/tmp/claude-0/-home-user-viran-prompt/cb198116-8bec-5130-afbb-4f1607772e2c/scratchpad/merge/canon_map.parquet"


@lru_cache(maxsize=1)
def mapping() -> dict:
    if os.environ.get("MERGE_BUYERS", "1") != "1":
        return {}
    path = os.environ.get("BUYER_MAP", DEFAULT_MAP)
    if not os.path.exists(path):
        print(f"  WARNING: buyer map {path} not found; buyers are not merged")
        return {}
    m = pd.read_parquet(path, columns=["bkey", "canon"])
    return dict(zip(m["bkey"], m["canon"]))


def canon(s: pd.Series) -> pd.Series:
    """Series of bkeys -> canonical bkeys (unmapped keys and nulls unchanged)."""
    mp = mapping()
    if not mp:
        return s
    return s.map(lambda b: mp.get(b, b) if isinstance(b, str) else b)
