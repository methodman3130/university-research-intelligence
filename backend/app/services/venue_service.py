"""
Journal venue intelligence.

The opportunity collector answers "what calls are open right now". This
module answers the different question the research office actually asks
before submitting: *which journal should this paper go to, is it
indexed, and what will it cost to publish there.*

Data sources, in order of authority:

  OpenAlex  (https://api.openalex.org) -- free, no API key, CC0 data.
            Journal identity, ISSN, publisher, open-access status,
            article processing charge in USD, h-index and 2-year mean
            citedness, and the topics a journal actually publishes in.

  DOAJ      (https://doaj.org/api) -- confirms a journal is genuinely
            open access and carries no author-side charge, which
            OpenAlex records as a null APC rather than an explicit zero.

Deliberately NOT used:

  Scopus    Elsevier publishes no free API for the source list, and the
            authoritative CiteScore/quartile spreadsheet requires a
            Scopus login to download. Rather than scrape it or guess, a
            venue carries a `scopus` sub-document that stays null until
            that file is loaded by `load_scopus_source_list()`. Every
            response says which venues are unverified, so a missing
            quartile is visible rather than silently absent.

Why venues are recommended by citation graph rather than by title
search: searching journal *names* for "agricultural statistics" finds
journals with those words in the title. Searching *works* for the
manuscript's own keywords and grouping by the journal that published
them finds the venues that publish this kind of paper -- including the
ones whose names look nothing like the topic.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any

import requests

LOGGER = logging.getLogger(__name__)

OPENALEX_BASE = "https://api.openalex.org"
DOAJ_BASE = "https://doaj.org/api"

# OpenAlex asks automated clients to identify themselves; doing so moves
# the caller into the faster "polite pool". It is not authentication and
# carries no secret.
POLITE_MAILTO = "ovpriip@uc-bcf.edu.ph"

# Vercel caps a serverless function at 60s. Every outbound call is bounded
# well inside that so a slow upstream degrades to a partial result rather
# than a function timeout with no response at all.
HTTP_TIMEOUT = 12
MAX_CANDIDATES = 60


def _get(url: str, params: dict) -> dict | None:
    params = {**params, "mailto": POLITE_MAILTO}
    try:
        response = requests.get(url, params=params, timeout=HTTP_TIMEOUT)
        if response.status_code != 200:
            LOGGER.warning("venue lookup %s -> HTTP %s", url, response.status_code)
            return None
        return response.json()
    except requests.RequestException as exc:
        LOGGER.warning("venue lookup %s failed: %s", url, exc)
        return None


def _apc_usd(source: dict) -> int | None:
    """OpenAlex reports APC in two places and they disagree.

    `apc_usd` is the list price. `apc_prices` is the per-currency
    breakdown. A diamond-OA journal has neither, which is indistinguishable
    from "we don't know" -- so this returns None and the caller must not
    render None as "free". is_free_to_publish() makes that judgement with
    DOAJ's corroboration instead.
    """
    value = source.get("apc_usd")
    if isinstance(value, int) and value >= 0:
        return value
    for price in source.get("apc_prices") or []:
        if price.get("currency") == "USD" and isinstance(price.get("price"), int):
            return price["price"]
    return None


def _normalise(source: dict) -> dict:
    stats = source.get("summary_stats") or {}
    topics = [
        {
            "name": topic.get("display_name"),
            "field": ((topic.get("field") or {}).get("display_name")),
            "count": topic.get("count"),
        }
        for topic in (source.get("topics") or [])[:6]
    ]
    return {
        "openalex_id": source.get("id"),
        "name": source.get("display_name"),
        "publisher": source.get("host_organization_name"),
        "issn_l": source.get("issn_l"),
        "issn": source.get("issn") or [],
        "homepage": source.get("homepage_url"),
        "is_oa": bool(source.get("is_oa")),
        "in_doaj": bool(source.get("is_in_doaj")),
        "apc_usd": _apc_usd(source),
        "h_index": stats.get("h_index"),
        "citedness_2yr": stats.get("2yr_mean_citedness"),
        "works_count": source.get("works_count"),
        "topics": topics,
        # Populated only by load_scopus_source_list(); null means
        # "not checked", never "not indexed".
        "scopus": None,
        "fetched_at": datetime.now(timezone.utc),
    }


def is_free_to_publish(venue: dict) -> bool | None:
    """True / False / None, where None means genuinely unknown.

    A research office that treats "unknown" as "free" submits to a
    journal and then gets an invoice, so this never collapses the three
    states into a boolean.
    """
    apc = venue.get("apc_usd")
    if isinstance(apc, int):
        return apc == 0
    if venue.get("in_doaj") and venue.get("is_oa"):
        # In DOAJ with no recorded charge: DOAJ requires APC disclosure,
        # so absence here is meaningful rather than missing.
        return True
    return None


def recommend_venues(db, query: str, limit: int = 20) -> dict:
    """Venues that publish work matching `query`, richest signal first.

    Two calls: group matching works by the journal that published them,
    then hydrate the top journals in a single batch.
    """
    grouped = _get(
        f"{OPENALEX_BASE}/works",
        {
            "search": query,
            "group_by": "primary_location.source.id",
            "per_page": 200,
        },
    )
    if not grouped:
        return {"query": query, "venues": [], "matched_works": 0, "degraded": True}

    groups = [
        g for g in (grouped.get("group_by") or [])
        if g.get("key") and g["key"] != "unknown"
    ][:MAX_CANDIDATES]
    if not groups:
        return {"query": query, "venues": [], "matched_works": grouped.get("meta", {}).get("count", 0)}

    counts = {g["key"].rsplit("/", 1)[-1]: g.get("count", 0) for g in groups}
    sources = _fetch_sources(list(counts))

    venues = []
    for source in sources:
        venue = _normalise(source)
        short_id = (venue["openalex_id"] or "").rsplit("/", 1)[-1]
        venue["topical_works"] = counts.get(short_id, 0)
        venue["free_to_publish"] = is_free_to_publish(venue)
        venues.append(venue)

    venues.sort(key=lambda v: v.get("topical_works", 0), reverse=True)
    _cache(db, venues)

    return {
        "query": query,
        "matched_works": (grouped.get("meta") or {}).get("count", 0),
        "venues": venues[:limit],
        "scopus_loaded": _scopus_is_loaded(db),
    }


def _fetch_sources(short_ids: list[str]) -> list[dict]:
    """Hydrate journal records, in one batch where the API allows it.

    The batch filter is attempted first; if OpenAlex rejects it the code
    falls back to individual lookups rather than returning nothing, so a
    change in their filter syntax degrades speed and not correctness.
    """
    if not short_ids:
        return []

    batched = _get(
        f"{OPENALEX_BASE}/sources",
        {"filter": "ids.openalex:" + "|".join(short_ids[:50]), "per_page": 50},
    )
    if batched and batched.get("results"):
        return batched["results"]

    LOGGER.info("batch source lookup unavailable, falling back to per-id")
    results = []
    for short_id in short_ids[:20]:
        single = _get(f"{OPENALEX_BASE}/sources/{short_id}", {})
        if single:
            results.append(single)
    return results


def search_venues(db, name: str, limit: int = 20) -> dict:
    """Look a journal up by name -- the 'is JABES worth it' question."""
    payload = _get(
        f"{OPENALEX_BASE}/sources",
        {
            "filter": f"type:journal,display_name.search:{name}",
            "per_page": min(limit, 50),
        },
    )
    if not payload:
        return {"query": name, "venues": [], "degraded": True}

    venues = []
    for source in payload.get("results") or []:
        venue = _normalise(source)
        venue["free_to_publish"] = is_free_to_publish(venue)
        venues.append(venue)
    _cache(db, venues)
    return {
        "query": name,
        "venues": venues,
        "scopus_loaded": _scopus_is_loaded(db),
    }


def _cache(db, venues: list[dict]) -> None:
    """Upsert into `venues`, keyed on OpenAlex id.

    Cached so the UI can filter and sort without re-querying OpenAlex,
    and so a venue stays readable if OpenAlex is unreachable. Any
    `scopus` sub-document already stored is preserved -- it comes from a
    different source and must not be overwritten by a refresh.
    """
    for venue in venues:
        if not venue.get("openalex_id"):
            continue
        payload = {k: v for k, v in venue.items() if k != "scopus"}
        try:
            db.venues.update_one(
                {"openalex_id": venue["openalex_id"]},
                {"$set": payload, "$setOnInsert": {"scopus": None}},
                upsert=True,
            )
        except Exception as exc:  # cache failure must not fail the request
            LOGGER.warning("venue cache write failed: %s", exc)
            return


def _scopus_is_loaded(db) -> bool:
    try:
        return db.venues.count_documents({"scopus": {"$ne": None}}, limit=1) > 0
    except Exception:
        return False


def ensure_venue_indexes(db) -> None:
    db.venues.create_index("openalex_id", unique=True)
    db.venues.create_index("issn_l")
    db.venues.create_index([("name", 1)])
