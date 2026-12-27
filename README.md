# cs419-interactive-media-search

## Local setup (Windows PowerShell)

Use Python 3.12 (64-bit). Run these commands from the project root. The first installation requires internet access. The retrieval pipeline runs on CPU.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m pip check
```

If the Python launcher cannot find 3.12, use `uv venv --python 3.12 --seed .venv` for the first command, or use the full path to a Python 3.12 executable. Skip environment creation if the project already has a working `.venv`.

Activation is optional. To use `python` directly in the current PowerShell session, run `.\.venv\Scripts\Activate.ps1`. In VS Code, select `.venv\Scripts\python.exe` as the interpreter.

## Prepare the data

Run [precompute_coco.ipynb](notebooks/precompute_coco.ipynb) in Google Colab with its own installation cell. Skip this step if you already have the exported files. Extract both `coco_data.zip` and `clip_text.zip` into the project root. The ZIP files already include the `data/` prefix.

The local app uses `data/images/`, `data/embeddings.npy`, `data/metadata.json`, `data/manifest.json` and `data/text_encoder/`. Keep these files and `.venv/` out of Git.

## Verify offline retrieval

Run this check against the full COCO val2017 export. It prints the highest-ranked image for an English query without downloading a model.

```powershell
@'
import json
from pathlib import Path
import numpy as np
import torch
from transformers import CLIPTextModelWithProjection, CLIPTokenizer

data = Path("data")
model_dir = data / "text_encoder"
tokenizer = CLIPTokenizer.from_pretrained(model_dir, local_files_only=True)
model = CLIPTextModelWithProjection.from_pretrained(model_dir, local_files_only=True).eval()
images = np.load(data / "embeddings.npy", allow_pickle=False)
records = json.loads((data / "metadata.json").read_text(encoding="utf-8"))
assert images.shape == (len(records), 512)
with torch.inference_mode():
    tokens = tokenizer("a dog outdoors", return_tensors="pt")
    query = torch.nn.functional.normalize(model(**tokens).text_embeds, dim=-1)
    row = int(np.argmax(images @ query[0].numpy()))
path = data / records[row]["path"]
assert path.is_file()
print(path)
'@ | .\.venv\Scripts\python.exe -
```
