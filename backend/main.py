"""Local API for the COCO image search project."""

import json
from contextlib import asynccontextmanager

from io import BytesIO
from typing import Literal

from fastapi import FastAPI, HTTPException, Query, Request, Response
from fastapi.responses import FileResponse
from PIL import Image

from .retrieval import DATA_DIR, ImageRetriever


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


app = FastAPI(title="CS419 Image Search", lifespan=lifespan)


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
         responses={200: {"content": {"image/jpeg": {}}}, 404: {"description": "Image not found"}})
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
