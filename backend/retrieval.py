"""Offline COCO search by text (F01) or image ID (F02)."""

import argparse
import json
from functools import lru_cache
from pathlib import Path
from time import perf_counter

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


class ImageRetriever:
    def __init__(self, data_dir=DATA_DIR):
        import numpy as np

        self.data_dir = Path(data_dir)
        self.records = json.loads((self.data_dir / "metadata.json").read_text("utf-8"))
        self.images = np.load(self.data_dir / "embeddings.npy", allow_pickle=False)
        ids = [record["id"] for record in self.records]
        if (not ids or len(set(ids)) != len(ids)
                or any(r["row"] != j for j, r in enumerate(self.records))
                or self.images.ndim != 2 or self.images.shape[0] != len(ids)):
            raise ValueError("Image index and metadata do not match.")
        if not np.allclose(np.linalg.norm(self.images, axis=1), 1, atol=1e-5):
            raise ValueError("Expected L2-normalized image embeddings.")
        self.ids = np.asarray(ids)
        self.row_by_id = {image_id: j for j, image_id in enumerate(ids)}
        self.model = None

    def load_text_encoder(self):
        if self.model is not None:
            return
        from transformers import CLIPTextModelWithProjection, CLIPTokenizer

        folder = self.data_dir / "text_encoder"
        self.tokenizer = CLIPTokenizer.from_pretrained(folder, local_files_only=True)
        model = CLIPTextModelWithProjection.from_pretrained(
            folder, local_files_only=True
        ).cpu().eval()
        if self.images.shape[1] != model.config.projection_dim:
            raise ValueError("Text and image embedding dimensions differ.")
        self.model = model

    @lru_cache(maxsize=128)
    def encode_text(self, text):
        import torch

        self.load_text_encoder()
        tokens = self.tokenizer(
            text, return_tensors="pt", truncation=True,
            max_length=self.model.config.max_position_embeddings,
        )
        with torch.inference_mode():
            vector = self.model(**tokens).text_embeds
            return torch.nn.functional.normalize(vector, dim=-1)[0].numpy()

    def search(self, text, top_k=5):
        text = text.strip()
        if not text:
            raise ValueError("Enter a non-empty query.")
        return self._rank(self.encode_text(text), top_k)

    def find_similar(self, image_id, top_k=5):
        row = self.row_by_id.get(image_id)
        if row is None:
            raise ValueError(f"Unknown image ID {image_id}. Use an Image ID from the results.")
        return self._rank(self.images[row], top_k, exclude_row=row)

    def _rank(self, query, top_k, exclude_row=None):
        import numpy as np

        if top_k < 1:
            raise ValueError("top_k must be positive.")
        # Both sides have unit norm, so the dot product equals cosine similarity.
        scores = self.images @ query
        rows = np.lexsort((self.ids, -scores))
        if exclude_row is not None:
            rows = rows[rows != exclude_row]
        return [dict(self.records[j], score=float(scores[j])) for j in rows[:top_k]]


def save_preview(results, folder, reference=None):
    from PIL import Image, ImageDraw, ImageOps

    items = results[:20]
    cols = max(1, min(5, len(items)))
    sheet = Image.new("RGB", (cols * 220, ((len(items) + cols - 1) // cols) * 200), "white")
    draw = ImageDraw.Draw(sheet)
    for i, item in enumerate(items):
        x, y = (i % cols) * 220, (i // cols) * 200
        with Image.open(folder / item["path"]) as image:
            thumb = ImageOps.contain(image, (214, 168))
            sheet.paste(thumb, (x + (220 - thumb.width) // 2, y + (168 - thumb.height) // 2))
        draw.text((x + 5, y + 174), f"#{i+1}   ID {item['id']}   {item['score']:.4f}", fill="black")
    if reference is not None:
        grid = sheet
        sheet = Image.new("RGB", (grid.width, grid.height + 210), "#172033")
        sheet.paste(grid, (0, 210))
        with Image.open(folder / reference["path"]) as image:
            thumb = ImageOps.contain(image, (sheet.width, 172))
            sheet.paste(thumb, ((sheet.width - thumb.width) // 2, 5))
        ImageDraw.Draw(sheet).text((sheet.width // 2, 193),
                                   f"Reference ID {reference['id']}", anchor="mm", fill="white")
    path = folder / ("f02_preview.jpg" if reference is not None else "f01_preview.jpg")
    sheet.save(path, quality=92)
    print(f"Preview (first {len(items)}): {path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    source = parser.add_mutually_exclusive_group()
    source.add_argument("query", nargs="?", help="English text, omit for interactive mode")
    source.add_argument("--image-id", type=int, help="Find similar images by COCO ID")
    parser.add_argument("-k", "--top-k", type=int, default=5)
    parser.add_argument("--preview", action="store_true",
                        help="Save up to 20 results to data/f01_preview.jpg or data/f02_preview.jpg")
    args = parser.parse_args()
    if args.top_k < 1 or (args.query is not None and not args.query.strip()):
        parser.error("Use a non-empty query and a positive --top-k.")

    print("Loading image index...", flush=True)
    retriever = ImageRetriever()
    print(f"Ready: {len(retriever.records)} images.")
    interactive = args.query is None and args.image_id is None
    if interactive:
        print("Enter text, :similar 377575 to search by ID, or :q to quit.")
    while True:
        query = args.query
        image_id = args.image_id
        if interactive:
            try:
                query = input("Query (type :q to quit)> ").strip()
            except (EOFError, KeyboardInterrupt):
                break
            if query == ":q":
                break
            if not query:
                continue
            if query.split()[0] == ":similar":
                try:
                    image_id = int(query.partition(" ")[2])
                except ValueError:
                    print("Usage: :similar 377575")
                    continue
        if image_id is None and retriever.model is None:
            print("Loading local CLIP text encoder on CPU...", flush=True)
            retriever.load_text_encoder()
        start = perf_counter()
        try:
            if image_id is None:
                results = retriever.search(query, args.top_k)
            else:
                results = retriever.find_similar(image_id, args.top_k)
        except ValueError as exc:
            if not interactive:
                parser.error(str(exc))
            print(exc)
            continue
        print(f"Search: {(perf_counter() - start) * 1000:.1f} ms")
        print("Rank  Image ID  Cosine  Path")
        for rank, item in enumerate(results, 1):
            print(f"{rank:>4}  {item['id']:>8}  {item['score']:.4f}  data/{item['path']}")
        if args.preview:
            reference = None if image_id is None else retriever.records[retriever.row_by_id[image_id]]
            save_preview(results, retriever.data_dir, reference)
        if not interactive:
            break


if __name__ == "__main__":
    main()
