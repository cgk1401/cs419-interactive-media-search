"""Offline COCO search by text, images or both, with negative text (F05) and feedback (F06)."""

import argparse
import json
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from time import perf_counter

DATA_DIR = Path(__file__).resolve().parents[1] / "data"


@dataclass(frozen=True)
class Feedback:
    positive: frozenset[int] = frozenset()
    negative: frozenset[int] = frozenset()

    def __post_init__(self):
        if self.positive & self.negative:
            raise ValueError("An image cannot be both liked and disliked.")

    def toggle(self, ids, like):
        if like:
            return Feedback(self.positive ^ ids, self.negative - ids)
        return Feedback(self.positive - ids, self.negative ^ ids)

    def __str__(self):
        return f"Like {sorted(self.positive)} | Dislike {sorted(self.negative)}"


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

    def search(self, text, top_k=5, *, negative_text="", feedback=None):
        text = text.strip()
        if not text:
            raise ValueError("Enter a non-empty query.")
        return self._rank(self.encode_text(text), top_k, negative_text=negative_text, feedback=feedback)

    def find_similar(self, image_id, top_k=5, *, negative_text="", feedback=None):
        return self.search_images([image_id], top_k, negative_text=negative_text, feedback=feedback)

    def search_images(self, image_ids, top_k=5, *, negative_text="", feedback=None):
        rows = self._reference_rows(image_ids)
        return self._rank(self._image_vector(rows), top_k, exclude_rows=rows, negative_text=negative_text, feedback=feedback)

    def _reference_rows(self, image_ids):
        # Stable summation order, with one vote per distinct reference.
        ids = sorted(set(image_ids))
        if not ids:
            raise ValueError("Select at least one image ID.")
        try:
            return tuple(self.row_by_id[i] for i in ids)
        except KeyError as exc:
            raise ValueError(f"Unknown image ID {exc.args[0]}. Use an Image ID from the results.") from None

    @lru_cache(maxsize=32)
    def _image_vector(self, rows):
        import numpy as np

        if len(rows) == 1:
            return self.images[rows[0]]
        mean = self.images[list(rows)].mean(axis=0)
        norm = np.linalg.norm(mean)
        if norm < 1e-8:
            raise ValueError("The reference vectors cancel out. Choose different images.")
        return mean / norm

    def search_combined(self, text, image_ids, image_weight=0.5, top_k=5, *, negative_text="", feedback=None):
        import numpy as np

        text = text.strip()
        if not text:
            raise ValueError("Enter a non-empty description.")
        if not 0 <= image_weight <= 1:
            raise ValueError("Image weight must be between 0 and 1.")
        rows = self._reference_rows(image_ids)
        if image_weight == 0:
            return self.search(text, top_k, negative_text=negative_text, feedback=feedback)
        image = self._image_vector(rows)
        if image_weight == 1:
            return self._rank(image, top_k, exclude_rows=rows, negative_text=negative_text, feedback=feedback)
        mixed = image_weight * image + (1 - image_weight) * self.encode_text(text)
        norm = np.linalg.norm(mixed)
        if norm < 1e-8:
            raise ValueError("The vectors cancel out. Adjust the image weight.")
        return self._rank(mixed / norm, top_k, exclude_rows=rows, negative_text=negative_text, feedback=feedback)

    def apply_feedback(self, base, feedback):
        """Rocchio from the original normalized query, after F05."""
        import numpy as np

        if not feedback or not (feedback.positive or feedback.negative):
            return base
        vector = base.copy()
        for ids, weight in ((feedback.positive, 0.6), (feedback.negative, -0.2)):
            if ids:
                rows = self._reference_rows(ids)
                vector += weight * self.images[list(rows)].mean(axis=0)
        norm = np.linalg.norm(vector)
        return vector / norm if norm > 1e-8 else base

    def _rank(self, query, top_k, exclude_rows=(), negative_text="", feedback=None):
        import numpy as np

        if top_k < 1:
            raise ValueError("top_k must be positive.")
        negative_text = negative_text.strip()
        if negative_text:
            # Never modify a cached text vector or a row of the image index in place.
            adjusted = query - 0.3 * self.encode_text(negative_text)
            norm = np.linalg.norm(adjusted)
            if norm < 1e-8:
                raise ValueError("Choose a different negative description.")
            query = adjusted / norm
        query = self.apply_feedback(query, feedback)
        # Both sides have unit norm, so the dot product equals cosine similarity.
        scores = self.images @ query
        rows = np.lexsort((self.ids, -scores))
        if exclude_rows:
            rows = rows[~np.isin(rows, exclude_rows)]
        return [dict(self.records[j], score=float(scores[j])) for j in rows[:top_k]]


def save_preview(results, folder, references=(), feature="f01", caption=None):
    from PIL import Image, ImageDraw, ImageOps

    items = results[:20]
    cols = min(5, max(1, len(items), len(references)))
    sheet = Image.new("RGB", (cols * 220, ((len(items) + cols - 1) // cols) * 200), "white")
    draw = ImageDraw.Draw(sheet)
    for i, item in enumerate(items):
        x, y = (i % cols) * 220, (i // cols) * 200
        with Image.open(folder / item["path"]) as image:
            thumb = ImageOps.contain(image, (214, 168))
            sheet.paste(thumb, (x + (220 - thumb.width) // 2, y + (168 - thumb.height) // 2))
        draw.text((x + 5, y + 174), f"#{i+1}   ID {item['id']}   {item['score']:.4f}", fill="black")
    if references:
        grid = sheet
        height = ((len(references) + cols - 1) // cols) * 210
        sheet = Image.new("RGB", (grid.width, grid.height + height), "#172033")
        sheet.paste(grid, (0, height))
        draw = ImageDraw.Draw(sheet)
        for i, ref in enumerate(references):
            row, col = divmod(i, cols)
            count = min(cols, len(references) - row * cols)
            cx = (grid.width - count * 220) // 2 + col * 220 + 110
            y = row * 210
            with Image.open(folder / ref["path"]) as image:
                thumb = ImageOps.contain(image, (214, 172))
                sheet.paste(thumb, (cx - thumb.width // 2, y + 5))
            draw.text((cx, y + 193), f"Reference ID {ref['id']}", anchor="mm", fill="white")
    if caption:
        grid = sheet
        sheet = Image.new("RGB", (grid.width, grid.height + 34), "#172033")
        sheet.paste(grid, (0, 34))
        draw = ImageDraw.Draw(sheet)
        # Keep long descriptions inside the preview.
        label = caption[:160]
        while draw.textlength(label) > sheet.width - 32:
            label = label[:-1]
        draw.text((10, 10), label + ("..." if label != caption else ""), fill="white")
    path = folder / f"{feature}_preview.jpg"
    sheet.save(path, quality=92)
    print(f"Preview (first {len(items)}): {path}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("query", nargs="?", help="English description, before --image-ids")
    source = parser.add_mutually_exclusive_group()
    source.add_argument("--image-id", type=int, help="Find similar images by COCO ID")
    source.add_argument("--image-ids", type=int, nargs="+", help="Space-separated reference IDs")
    parser.add_argument("--image-weight", type=float, help="Image share for combined search (0 to 1, default 0.5)")
    parser.add_argument("--negative", help="Reduce the influence of images matching this description")
    parser.add_argument("--like", nargs="+", type=int, help="Relevant COCO IDs")
    parser.add_argument("--dislike", nargs="+", type=int, help="Irrelevant COCO IDs")
    parser.add_argument("-k", "--top-k", type=int, default=5)
    parser.add_argument("--preview", action="store_true",
                        help="Save up to 20 results to data/fXX_preview.jpg")
    args = parser.parse_args()
    if args.top_k < 1 or (args.query is not None and not args.query.strip()):
        parser.error("Use a non-empty query and a positive --top-k.")
    if args.image_weight is not None:
        if args.query is None or (args.image_id is None and not args.image_ids):
            parser.error("--image-weight requires text and at least one reference image.")
        if not 0 <= args.image_weight <= 1:
            parser.error("--image-weight must be between 0 and 1.")

    interactive = args.query is None and args.image_id is None and args.image_ids is None
    if args.negative is not None and (interactive or not args.negative.strip()):
        parser.error("--negative needs a non-empty phrase and a main text or image query.")
    if interactive and (args.like or args.dislike):
        parser.error("Feedback requires a main text or image query.")
    try:
        initial = Feedback(frozenset(args.like or []), frozenset(args.dislike or []))
    except ValueError as exc:
        parser.error(str(exc))
    print("Loading image index...", flush=True)
    retriever = ImageRetriever()
    print(f"Ready: {len(retriever.records)} images.")
    last_search = None
    # Keep draft selections separate from the history of applied rankings.
    draft = Feedback()
    history = [draft]
    position = 0
    if interactive:
        print("Enter text, :similar 377575, :multi 377575 149568 90003, or :q to quit.")
        print("Combine: :combine 377575 149568 | on the beach   Adjust: :weight 0.3")
        print("Reduce matches: :negative cat   Restore: :clear-negative")
        print("Feedback: :like 263594, :dislike 347544 534673, :refine, :reset, :undo, :redo")
    while True:
        feedback = initial
        action = None
        query = args.query
        image_id = args.image_id
        image_ids = args.image_ids
        weight = 0.5 if args.image_weight is None else args.image_weight
        negative = (args.negative or "").strip()
        caption = None
        if interactive:
            try:
                query = input("Query (type :q to quit)> ").strip()
            except (EOFError, KeyboardInterrupt):
                break
            if query == ":q":
                break
            if not query:
                continue
            command, *values = query.split()
            if command in (":like", ":dislike", ":refine", ":reset", ":undo", ":redo"):
                if last_search is None:
                    print("Run a text or image search first.")
                    continue
                if command in (":like", ":dislike"):
                    try:
                        selected = frozenset(map(int, values))
                        retriever._reference_rows(selected)
                    except ValueError as exc:
                        print(exc)
                        continue
                    draft = draft.toggle(selected, command == ":like")
                    print(f"{draft} | Type :refine to apply.")
                    continue
                if values:
                    print(f"Usage: {command}")
                    continue
                action = command
                query, image_id, image_ids, weight, negative = last_search
                if action in (":undo", ":redo"):
                    target = position + (-1 if action == ":undo" else 1)
                    if not 0 <= target < len(history):
                        print("No more feedback history in this search.")
                        continue
                    feedback = history[target]
                else:
                    feedback = draft if action == ":refine" else Feedback()
            elif command in (":negative", ":clear-negative"):
                if last_search is None:
                    print("Run a text or image search first.")
                    continue
                if (command == ":negative") != bool(values):
                    print("Usage: :negative cat or :clear-negative")
                    continue
                query, image_id, image_ids, weight, _ = last_search
                negative = " ".join(values)
            elif command == ":combine":
                left, _, query = query.partition("|")
                try:
                    image_ids = list(map(int, left.split()[1:]))
                    if not image_ids or not query.strip():
                        raise ValueError
                    query = query.strip()
                except ValueError:
                    print("Usage: :combine 377575 149568 | on the beach")
                    continue
            elif command == ":weight":
                if last_search is None or last_search[0] is None or last_search[2] is None:
                    print("Run :combine first.")
                    continue
                try:
                    weight = float(values[0])
                    if len(values) != 1 or not 0 <= weight <= 1:
                        raise ValueError
                except (ValueError, IndexError):
                    print("Usage: :weight 0.3 (between 0 and 1)")
                    continue
                query, _, image_ids, _, negative = last_search
            elif command in (":similar", ":multi"):
                query = None
                try:
                    if command == ":similar" and len(values) == 1:
                        image_id = int(values[0])
                    elif command == ":multi" and values:
                        image_ids = list(map(int, values))
                    else:
                        raise ValueError
                except ValueError:
                    print("Usage: :similar 377575 or :multi 377575 149568 90003")
                    continue
        if (negative or (query is not None and weight < 1)) and retriever.model is None:
            print("Loading local CLIP text encoder on CPU...", flush=True)
            retriever.load_text_encoder()
        start = perf_counter()
        try:
            if query is not None and (image_ids or image_id is not None):
                feature, ids = "f04", list(dict.fromkeys(image_ids or [image_id]))
                results = retriever.search_combined(query, ids, weight, args.top_k, negative_text=negative, feedback=feedback)
                image_id, image_ids = None, ids
                caption = f"Image {weight:.0%} / Text {1-weight:.0%} | {query}"
            elif image_ids is not None:
                results = retriever.search_images(image_ids, args.top_k, negative_text=negative, feedback=feedback)
                feature, ids = "f03", list(dict.fromkeys(image_ids))
            elif image_id is not None:
                results = retriever.find_similar(image_id, args.top_k, negative_text=negative, feedback=feedback)
                feature, ids = "f02", [image_id]
            else:
                results = retriever.search(query, args.top_k, negative_text=negative, feedback=feedback)
                feature, ids = "f01", []
        except ValueError as exc:
            if not interactive:
                parser.error(str(exc))
            print(exc)
            continue
        print(f"Search: {(perf_counter() - start) * 1000:.1f} ms")
        if action is None:
            history, position = [feedback], 0
        elif action in (":undo", ":redo"):
            position = target
        elif feedback != history[position]:
            history[position + 1:] = [feedback]
            position += 1
        draft = feedback
        last_search = query, image_id, image_ids, weight, negative
        if negative:
            feature = "f05"
            caption = f"Reduce: {negative} | {caption or query or 'Image search'}"
        if feedback.positive or feedback.negative:
            feature = "f06"
            caption = f"{feedback} | {caption or query or 'Image search'}"
        if caption:
            print(caption)
        print("Rank  Image ID  Cosine  Path")
        for rank, item in enumerate(results, 1):
            print(f"{rank:>4}  {item['id']:>8}  {item['score']:.4f}  data/{item['path']}")
        if args.preview:
            refs = [retriever.records[retriever.row_by_id[i]] for i in ids[:20]]
            if len(ids) > len(refs):
                print(f"Showing first 20 of {len(ids)} references. All were used for search.")
            save_preview(results, retriever.data_dir, refs, feature, caption)
        if not interactive:
            break


if __name__ == "__main__":
    main()
