"""End-to-end checks for the specific COCO export used in the demo."""

import json

import pytest
from fastapi.testclient import TestClient

from backend.main import DATA_DIR, app

pytestmark = pytest.mark.coco


@pytest.fixture(scope="module")
def client():
    manifest = DATA_DIR / "manifest.json"
    if not manifest.exists() or json.loads(manifest.read_text("utf-8"))["count"] != 5000:
        pytest.skip("Full COCO val2017 export required (README section 1)")
    with TestClient(app) as api:
        yield api


@pytest.mark.parametrize(("body", "expected_id"), [
    ({"text": "a dog outdoors"}, 377575),
    ({"reference_ids": [377575]}, 149568),
    ({"reference_ids": [377575, 149568, 90003]}, 364636),
    ({"reference_ids": [377575], "text": "on the beach", "image_weight": 0.4}, 355905),
    ({"text": "a blue car", "negative_text": "train"}, 135410),
    ({"text": "a blue car", "negative_text": "train",
      "positive_ids": [263594], "negative_ids": [347544, 534673]}, 263594),
], ids=["F01", "F02", "F03", "F04", "F05", "F06"])
def test_demo_search(client, body, expected_id):
    response = client.post("/search", json={**body, "limit": 5})
    assert response.status_code == 200, response.text
    results = response.json()["results"]
    assert len(results) == 5
    assert results[0]["id"] == expected_id
    assert client.get(results[0]["thumbnail_url"]).headers["content-type"] == "image/jpeg"


def test_swagger_examples(client):
    schema = client.get("/openapi.json").json()
    operation = schema["paths"]["/search"]["post"]
    examples = operation["requestBody"]["content"]["application/json"]["examples"]
    assert examples
    for example in examples.values():
        response = client.post("/search", json=example["value"])
        assert response.status_code == 200, response.text
        assert response.json()["results"]
