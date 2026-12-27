"""Local API for the COCO image search project."""

import json
import logging
from contextlib import asynccontextmanager
from io import BytesIO
from time import perf_counter
from typing import Annotated, Literal

from fastapi import Body, FastAPI, HTTPException, Query, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from PIL import Image
from pydantic import BaseModel, ConfigDict, Field, StrictInt, model_validator
from starlette.exceptions import HTTPException as StarletteHTTPException

from .retrieval import DATA_DIR, Feedback, ImageRetriever


@asynccontextmanager
async def lifespan(app: FastAPI):
    manifest = json.loads((DATA_DIR / "manifest.json").read_text(encoding="utf-8"))
    retriever = ImageRetriever(DATA_DIR)
    if retriever.images.shape != (manifest["count"], manifest["dimension"]):
        raise ValueError("Image index shape does not match data/manifest.json.")

    retriever.load_text_encoder()
    app.state.retriever = retriever
    app.state.model_name = manifest["model"]
    try:
        yield
    finally:
        del app.state.retriever


class ErrorDetail(BaseModel):
    code: str
    message: str


class ErrorResponse(BaseModel):
    error: ErrorDetail


app = FastAPI(
    title="CS419 Image Search",
    lifespan=lifespan,
    responses={422: {"model": ErrorResponse}, 500: {"model": ErrorResponse}},
)


def error_response(status, code, message, headers=None):
    return JSONResponse(
        status_code=status, headers=headers,
        content={"error": {"code": code, "message": message}},
    )


@app.exception_handler(RequestValidationError)
async def validation_error(request: Request, exc: RequestValidationError):
    issue = exc.errors()[0]
    field = ".".join(map(str, issue["loc"][1:]))
    message = issue["msg"].removeprefix("Value error, ")
    return error_response(422, "INVALID_REQUEST", f"{field}: {message}" if field else message)


@app.exception_handler(StarletteHTTPException)
async def http_error(request: Request, exc: StarletteHTTPException):
    codes = {404: "NOT_FOUND", 405: "METHOD_NOT_ALLOWED", 422: "INVALID_QUERY"}
    if isinstance(exc, HTTPException) and exc.status_code == 404:
        code = "IMAGE_NOT_FOUND"
    else:
        code = codes.get(exc.status_code, "HTTP_ERROR")
    return error_response(exc.status_code, code, str(exc.detail), exc.headers)


@app.middleware("http")
async def unexpected_error(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logging.getLogger(__name__).exception("Failed %s %s", request.method, request.url.path)
        return error_response(500, "INTERNAL_SERVER_ERROR", "Unable to process the request.")


# Wrap error responses too, so the frontend can read them.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
)


@app.get("/health")
async def health(request: Request):
    """Report the loaded text encoder and image index."""
    retriever = request.app.state.retriever
    return {
        "status": "ok",
        "model": request.app.state.model_name,
        "device": retriever.model.device.type,
        "total_images": len(retriever.records),
    }


def image_links(image_id: int):
    url = f"/images/{image_id}"
    return {"id": image_id, "image_url": url, "thumbnail_url": f"{url}?size=thumb"}


class SearchRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    text: str = ""
    negative_text: str = Field(
        default="", description="Optional phrase to downrank matching images, not a hard filter."
    )
    reference_ids: list[StrictInt] = Field(default_factory=list)
    positive_ids: frozenset[StrictInt] = Field(default_factory=frozenset, description="Relevant image IDs")
    negative_ids: frozenset[StrictInt] = Field(default_factory=frozenset, description="Irrelevant image IDs")
    image_weight: float = Field(
        default=0.5, ge=0, le=1, strict=True,
        description="Image share for combined queries only. 0 = text only, 1 = images only.",
    )
    offset: StrictInt = Field(default=0, ge=0)
    limit: StrictInt = Field(default=24, ge=1, le=100)

    @model_validator(mode="after")
    def validate_query(self):
        if not self.text and not self.reference_ids:
            raise ValueError("Provide text, reference_ids, or both.")
        if "image_weight" in self.model_fields_set and not (self.text and self.reference_ids):
            raise ValueError("image_weight requires both text and reference_ids.")
        self.reference_ids = list(dict.fromkeys(self.reference_ids))
        return self


SEARCH_EXAMPLES = {
    "F01 - Text": {"value": {"text": "a dog outdoors", "limit": 5}},
    "F02 - Find similar": {"value": {"reference_ids": [377575], "limit": 5}},
    "F03 - Multiple images": {"value": {"reference_ids": [377575, 149568, 90003], "limit": 5}},
    "F04 - Image and text": {
        "value": {"text": "on the beach", "reference_ids": [377575], "image_weight": 0.4, "limit": 5}
    },
    "F04 - Multiple images and text": {
        "value": {"text": "on the beach", "reference_ids": [377575, 149568], "limit": 5}
    },
    "F05 - Negative text": {
        "value": {"text": "a blue car", "negative_text": "train", "limit": 5}
    },
    "F05 - Combined search with negative text": {
        "value": {
            "text": "on the beach", "reference_ids": [377575, 149568],
            "image_weight": 0.4, "negative_text": "people", "limit": 5,
        }
    },
    "F06 - Relevance feedback": {
        "value": {
            "text": "a blue car", "negative_text": "train",
            "positive_ids": [263594], "negative_ids": [347544, 534673], "limit": 5,
        }
    },
}


@app.post("/search", responses={404: {"model": ErrorResponse, "description": "Unknown image ID"}})
def search_images(body: Annotated[SearchRequest, Body(openapi_examples=SEARCH_EXAMPLES)], request: Request):
    """Search by text, COCO IDs or both. Send the full feedback selection on each request."""
    retriever = request.app.state.retriever
    start = perf_counter()
    ids = body.reference_ids
    try:
        feedback = Feedback(positive=body.positive_ids, negative=body.negative_ids)
    except ValueError as exc:
        return error_response(422, "INVALID_FEEDBACK", str(exc))
    for group, values in (("reference", ids), ("feedback", feedback.positive | feedback.negative)):
        for image_id in values:
            if image_id not in retriever.row_by_id:
                raise HTTPException(404, f"Unknown {group} image ID: {image_id}")
    for field in ("text", "negative_text"):
        text = getattr(body, field)
        if text:
            max_tokens = retriever.model.config.max_position_embeddings
            tokens = retriever.tokenizer(text, truncation=False, verbose=False)["input_ids"]
            if len(tokens) > max_tokens:
                return error_response(422, "TEXT_TOO_LONG", f"{field} exceeds {max_tokens} CLIP tokens including special tokens.")
    total = len(retriever.records) - (len(ids) if body.image_weight > 0 else 0)
    page = []
    if body.offset < total:
        options = {
            "top_k": min(body.offset + body.limit, total),
            "negative_text": body.negative_text,
            "feedback": feedback,
        }
        try:
            if ids and body.text:
                ranked = retriever.search_combined(body.text, ids, image_weight=body.image_weight, **options)
            elif not ids:
                ranked = retriever.search(body.text, **options)
            elif len(ids) == 1:
                ranked = retriever.find_similar(ids[0], **options)
            else:
                ranked = retriever.search_images(ids, **options)
        except ValueError as exc:
            raise HTTPException(422, str(exc)) from exc
        page = ranked[body.offset:]
    elapsed_ms = (perf_counter() - start) * 1000
    return {
        "total": total,
        "offset": body.offset,
        "limit": body.limit,
        "has_more": body.offset + len(page) < total,
        "search_time_ms": round(elapsed_ms, 2),
        "results": [
            {**image_links(item["id"]), "score": item["score"]} for item in page
        ],
    }


@app.get("/images")
async def browse_images(
    request: Request,
    offset: int = Query(0, ge=0),
    limit: int = Query(24, ge=1, le=100),
):
    """Browse images in index order, starting at a zero-based offset."""
    records = request.app.state.retriever.records
    page = records[offset:offset + limit]
    return {
        "total": len(records),
        "offset": offset,
        "limit": limit,
        "has_more": offset + len(page) < len(records),
        "results": [image_links(record["id"]) for record in page],
    }


@app.get("/images/{image_id}", response_class=Response,
         responses={200: {"content": {"image/jpeg": {}}}, 404: {"model": ErrorResponse, "description": "Image not found"}})
def get_image(request: Request, image_id: int, size: Literal["full", "thumb"] = "full"):
    """Return a JPEG by COCO ID, optionally resized to fit within 320 x 320."""
    retriever = request.app.state.retriever
    row = retriever.row_by_id.get(image_id)
    if row is None:
        raise HTTPException(404, "Image ID not found")

    path = (retriever.data_dir / retriever.records[row]["path"]).resolve()
    if (path.parent != (retriever.data_dir / "images").resolve()
            or path.suffix.lower() != ".jpg" or not path.is_file()):
        raise HTTPException(404, "Image file not found")
    if size == "full":
        return FileResponse(path, media_type="image/jpeg")

    output = BytesIO()
    with Image.open(path) as image:
        image.thumbnail((320, 320))
        image.convert("RGB").save(output, "JPEG", quality=85)
    return Response(output.getvalue(), media_type="image/jpeg")
