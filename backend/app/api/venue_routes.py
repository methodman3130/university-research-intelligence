"""
Journal venue endpoints.

Answers "where should this paper go", as distinct from the opportunity
feed's "what is open right now". See app/services/venue_service.py for
why venues are matched through the citation graph rather than by title.
"""

from fastapi import APIRouter, Depends, HTTPException, Query

from app.core.database import get_db
from app.core.security import get_current_user
from app.services import venue_service

router = APIRouter(prefix="/venues", tags=["venues"])


def _strip_mongo_id(venue: dict) -> dict:
    venue = dict(venue)
    venue.pop("_id", None)
    return venue


@router.get("/recommend")
def recommend(
    q: str = Query(min_length=3, max_length=300, description="Abstract, title or keywords"),
    limit: int = Query(20, ge=1, le=50),
    free_only: bool = False,
    open_access_only: bool = False,
    max_apc: int | None = Query(None, ge=0),
    min_h_index: int | None = Query(None, ge=0),
    user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Venues that publish work like `q`, filtered to what we can afford.

    Filters are applied after retrieval rather than pushed into the
    upstream query: the ranking signal is how many topically-matching
    papers a venue published, and that count has to be computed over the
    unfiltered set or a cheap journal with few matches would outrank a
    free one with many.
    """
    result = venue_service.recommend_venues(db, q, limit=50)
    venues = result["venues"]

    if open_access_only:
        venues = [v for v in venues if v.get("is_oa")]
    if free_only:
        # Only venues positively known to be free. Unknown is excluded,
        # because the cost of a wrong "free" here is a surprise invoice.
        venues = [v for v in venues if v.get("free_to_publish") is True]
    if max_apc is not None:
        venues = [
            v for v in venues
            if isinstance(v.get("apc_usd"), int) and v["apc_usd"] <= max_apc
        ]
    if min_h_index is not None:
        venues = [
            v for v in venues
            if isinstance(v.get("h_index"), int) and v["h_index"] >= min_h_index
        ]

    result["venues"] = [_strip_mongo_id(v) for v in venues[:limit]]
    result["filtered_from"] = len(result["venues"])
    return result


@router.get("/search")
def search(
    q: str = Query(min_length=2, max_length=200, description="Journal name"),
    limit: int = Query(20, ge=1, le=50),
    user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Look up a named journal -- 'is JABES indexed, what does it cost'."""
    result = venue_service.search_venues(db, q, limit=limit)
    result["venues"] = [_strip_mongo_id(v) for v in result["venues"]]
    return result


@router.get("/saved")
def saved(
    limit: int = Query(100, ge=1, le=500),
    user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    """Everything looked up so far, served from cache.

    Works when OpenAlex is unreachable, which matters on a serverless
    cold start competing with an upstream rate limit.
    """
    cursor = db.venues.find().sort("h_index", -1).limit(limit)
    return {"venues": [_strip_mongo_id(v) for v in cursor]}


@router.get("/{openalex_short_id}")
def detail(
    openalex_short_id: str,
    user: dict = Depends(get_current_user),
    db=Depends(get_db),
):
    venue = db.venues.find_one(
        {"openalex_id": f"https://openalex.org/{openalex_short_id}"}
    )
    if not venue:
        raise HTTPException(status_code=404, detail="Venue not found. Search for it first.")
    return _strip_mongo_id(venue)
