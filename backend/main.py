"""Local API for the COCO image search project."""

import json
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request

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
