"""F01: offline text-to-image retrieval over the exported COCO index."""

import argparse
import json
from functools import lru_cache
from pathlib import Path
from time import perf_counter

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


class ImageRetriever:
    def __init__(self, data_dir=DATA_DIR):
        import numpy as np
        from transformers import CLIPTextModelWithProjection, CLIPTokenizer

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
        folder = self.data_dir / "text_encoder"
        self.tokenizer = CLIPTokenizer.from_pretrained(folder, local_files_only=True)
        self.model = CLIPTextModelWithProjection.from_pretrained(
            folder, local_files_only=True
        ).cpu().eval()
        if self.images.shape[1] != self.model.config.projection_dim:
            raise ValueError("Text and image embedding dimensions differ.")

    @lru_cache(maxsize=128)
    def encode_text(self, text):
        import torch

        tokens = self.tokenizer(
            text, return_tensors="pt", truncation=True,
            max_length=self.model.config.max_position_embeddings,
        )
        with torch.inference_mode():
            vector = self.model(**tokens).text_embeds
            return torch.nn.functional.normalize(vector, dim=-1)[0].numpy()

    def search(self, text, top_k=5):
        import numpy as np

        text = text.strip()
        if not text:
            raise ValueError("Enter a non-empty query.")
        if top_k < 1:
            raise ValueError("top_k must be positive.")
        # Both sides have unit norm, so the dot product equals cosine similarity.
        scores = self.images @ self.encode_text(text)
        rows = np.lexsort((self.ids, -scores))[:top_k]
        return [dict(self.records[j], score=float(scores[j])) for j in rows]


def save_preview(results, folder):
    from PIL import Image, ImageDraw, ImageOps

    items = results[:20]
    cols = min(5, len(items))
    sheet = Image.new("RGB", (cols * 220, ((len(items) + cols - 1) // cols) * 200), "white")
    draw = ImageDraw.Draw(sheet)
    for i, item in enumerate(items):
        x, y = (i % cols) * 220, (i // cols) * 200
        with Image.open(folder / item["path"]) as image:
            thumb = ImageOps.contain(image, (214, 168))
            sheet.paste(thumb, (x + (220 - thumb.width) // 2, y + (168 - thumb.height) // 2))
        draw.text((x + 5, y + 174), f"#{i+1}   ID {item['id']}   {item['score']:.4f}", fill="black")
    path = folder / "f01_preview.jpg"
    sheet.save(path, quality=92)
    print(f"Preview (first {len(items)}): {path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", nargs="?", help="English text, omit for interactive mode")
    parser.add_argument("-k", "--top-k", type=int, default=5)
    parser.add_argument("--preview", action="store_true",
                        help="Overwrite data/f01_preview.jpg with up to 20 results")
    args = parser.parse_args()
    if args.top_k < 1 or (args.query is not None and not args.query.strip()):
        parser.error("Use a non-empty query and a positive --top-k.")

    print("Loading local CLIP text encoder and image index on CPU...", flush=True)
    retriever = ImageRetriever()
    print(f"Ready: {len(retriever.records)} images.")
    while True:
        query = args.query
        if query is None:
            try:
                query = input("Query (type :q to quit)> ").strip()
            except (EOFError, KeyboardInterrupt):
                break
            if query == ":q":
                break
            if not query:
                continue
        start = perf_counter()
        results = retriever.search(query, args.top_k)
        print(f"Search: {(perf_counter() - start) * 1000:.1f} ms")
        print("Rank  Image ID  Cosine  Path")
        for rank, item in enumerate(results, 1):
            print(f"{rank:>4}  {item['id']:>8}  {item['score']:.4f}  data/{item['path']}")
        if args.preview:
            save_preview(results, retriever.data_dir)
        if args.query is not None:
            break


if __name__ == "__main__":
    main()
