"""Fast API checks with a tiny image index and a deterministic text encoder."""

import json
from io import BytesIO
from types import SimpleNamespace

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image

from backend import main


@pytest.fixture(scope="module")
def client(tmp_path_factory):
    root = tmp_path_factory.mktemp("index")
    (root / "images").mkdir()
    ids = [40, 10, 30, 20, 50]
    records = []
    for row, image_id in enumerate(ids):
        path = f"images/{image_id}.jpg"
        Image.new("RGB", (640, 400), (image_id, 0, 0)).save(root / path)
        records.append({"id": image_id, "row": row, "path": path})
    (root / "metadata.json").write_text(json.dumps(records))
    manifest = {"count": len(ids), "dimension": 2, "model": "test"}
    (root / "manifest.json").write_text(json.dumps(manifest))
    np.save(root / "embeddings.npy", np.array([
        [1, 0], [0, 1], [0.8, 0.6], [0.8, -0.6], [-1, 0]
    ], dtype=np.float32))

    def load_encoder(self):
        self.model = SimpleNamespace(device=SimpleNamespace(type="cpu"),
                                     config=SimpleNamespace(max_position_embeddings=77))
        self.tokenizer = lambda text, **kwargs: {"input_ids": [0, *text.split(), 1]}

    def encode(self, text):
        return np.array([0, 1] if text == "up" else [1, 0], dtype=np.float32)

    # Restore the real paths and encoder before running the COCO suite.
    with pytest.MonkeyPatch.context() as patch:
        patch.setattr(main, "DATA_DIR", root)
        patch.setattr(main.ImageRetriever, "load_text_encoder", load_encoder)
        patch.setattr(main.ImageRetriever, "encode_text", encode)
        with TestClient(main.app) as api:
            yield api


def search(client, **body):
    response = client.post("/search", json=body)
    assert response.status_code == 200, response.text
    return response.json()


def ids(page):
    return [item["id"] for item in page["results"]]


def test_health(client):
    assert client.get("/health").json() == {
        "status": "ok", "device": "cpu", "model": "test", "total_images": 5,
    }


def test_browse_and_serve_images(client):
    first = client.get("/images?limit=3").json()
    last = client.get("/images?offset=3&limit=3").json()
    assert first["has_more"] and not last["has_more"]
    assert ids(first) + ids(last) == [40, 10, 30, 20, 50]
    item = first["results"][0]
    for key, size in [("image_url", (640, 400)), ("thumbnail_url", (320, 200))]:
        response = client.get(item[key])
        assert response.headers["content-type"] == "image/jpeg"
        with Image.open(BytesIO(response.content)) as image:
            assert image.size == size


def test_f01_cosine_and_tie_break(client):
    page = search(client, text="right")
    assert ids(page) == [40, 20, 30, 10, 50]
    assert [r["score"] for r in page["results"]] == pytest.approx([1, .8, .8, 0, -1])


def test_f02_f03_exclude_references_before_pagination(client, monkeypatch):
    def unexpected(*args):
        pytest.fail("Image-only search called the text encoder")

    monkeypatch.setattr(main.ImageRetriever, "encode_text", unexpected)
    assert ids(search(client, reference_ids=[40])) == [20, 30, 10, 50]
    refs = [40, 10, 40]
    first = search(client, reference_ids=refs, limit=2)
    last = search(client, reference_ids=refs, limit=2, offset=2)
    assert first["total"] == 3 and first["has_more"] and not last["has_more"]
    assert first["results"] + last["results"] == search(client, reference_ids=[10, 40])["results"]
    assert ids(first) + ids(last) == [30, 20, 50]
    assert first["results"][0]["score"] == pytest.approx(1.4 / np.sqrt(2))
    assert not search(client, reference_ids=refs, offset=3)["results"]


def test_f04_weight_endpoints_and_fusion(client):
    body = {"text": "up", "reference_ids": [40]}
    for weight, single in [(0, {"text": "up"}), (1, {"reference_ids": [40]})]:
        page = search(client, **body, image_weight=weight)
        expected = search(client, **single)
        assert page["results"] == expected["results"]
        assert page["total"] == expected["total"]
    mixed = search(client, **body, image_weight=.4)
    assert ids(mixed)[0] == 30
    assert mixed["results"][0]["score"] == pytest.approx(.68 / np.hypot(.4, .6))


def test_f05_negative_text_and_reset(client):
    original = search(client, text="right")
    page = search(client, text="right", negative_text="up")
    assert page["total"] == original["total"]
    assert ids(page).index(10) > ids(page).index(20)
    assert page["results"][1]["score"] == pytest.approx(.98 / np.hypot(1, .3))
    assert search(client, text="right", negative_text="")["results"] == original["results"]


def test_f06_feedback_applies_once_after_negative_text(client):
    query = {"text": "right", "negative_text": "up"}
    original = search(client, **query)
    feedback = {"positive_ids": [10, 10], "negative_ids": [20, 40]}
    page = search(client, **query, **feedback)
    vector = np.array([1, -.3]) / np.hypot(1, .3) + .6 * np.array([0, 1]) - .2 * np.array([.9, -.3])
    scores = {item["id"]: item["score"] for item in page["results"]}
    assert scores[10] == pytest.approx(vector[1] / np.linalg.norm(vector))
    assert page["results"] == search(client, **query, **feedback)["results"]
    assert original["results"] == search(client, **query)["results"]


@pytest.mark.parametrize("body, status, code", [
    ({"text": "  "}, 422, "INVALID_REQUEST"),
    ({"negative_text": "up"}, 422, "INVALID_REQUEST"),
    ({"text": "right", "limit": 101}, 422, "INVALID_REQUEST"),
    ({"text": "right", "offset": -1}, 422, "INVALID_REQUEST"),
    ({"text": "up", "image_weight": .5}, 422, "INVALID_REQUEST"),
    ({"text": "up", "reference_ids": [40], "image_weight": 1.1}, 422, "INVALID_REQUEST"),
    ({"reference_ids": [40, 50]}, 422, "INVALID_QUERY"),
    ({"reference_ids": [999]}, 404, "IMAGE_NOT_FOUND"),
    ({"text": "up", "positive_ids": [999]}, 404, "IMAGE_NOT_FOUND"),
    ({"text": "up", "positive_ids": [10], "negative_ids": [10]}, 422, "INVALID_FEEDBACK"),
    ({"text": "up " * 76}, 422, "TEXT_TOO_LONG"),
    ({"text": "right", "negative_text": "up " * 76}, 422, "TEXT_TOO_LONG"),
])
def test_search_errors(client, body, status, code):
    response = client.post("/search", json=body)
    assert response.status_code == status
    error = response.json()["error"]
    assert error["code"] == code and error["message"]


@pytest.mark.parametrize("origin, allowed", [
    ("http://localhost:5173", True),
    ("http://127.0.0.1:5173", True),
    ("http://localhost:5000", False),
])
def test_cors(client, origin, allowed):
    response = client.options("/search", headers={
        "Origin": origin, "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "Content-Type",
    })
    assert response.status_code == (200 if allowed else 400)
    assert response.headers.get("access-control-allow-origin") == (origin if allowed else None)


def test_internal_error_is_not_exposed(client, monkeypatch):
    def fail(*args, **kwargs):
        raise RuntimeError("private test details")

    monkeypatch.setattr(main.ImageRetriever, "search", fail)
    response = client.post("/search", json={"text": "right"}, headers={"Origin": "http://localhost:5173"})
    assert response.status_code == 500
    assert response.json()["error"]["code"] == "INTERNAL_SERVER_ERROR"
    assert "private test details" not in response.text
    assert response.headers["access-control-allow-origin"] == "http://localhost:5173"
