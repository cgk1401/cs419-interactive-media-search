# Interactive Image Search with Text and Reference Images


Search 5,000 COCO 2017 validation images with English text, one or more reference photos, or both. The system ranks images by cosine similarity in OpenAI CLIP's shared embedding space. You can adjust the text and image weights, reduce the influence of an unwanted concept, and rerank results with Rocchio relevance feedback.

For the **first run**, build the index in Google Colab, download two archives, then run FastAPI and React locally. For **later runs**, reuse the files in `data/` and go directly to [Start the application](#4-start-the-application). Local search runs on the CPU.

## 1. Generate the data in Google Colab

[Open the notebook in Colab](https://colab.research.google.com/github/cgk1401/cs419-interactive-media-search/blob/main/notebooks/precompute_coco.ipynb) or upload [precompute_coco.ipynb](notebooks/precompute_coco.ipynb) to Colab. The notebook uses Colab's `/content` directory.

1. Connect to a runtime. A GPU speeds up image encoding. The notebook also supports CPU execution.
2. Select **Runtime > Run all**. The notebook downloads the COCO validation archive, verifies its checksum, and loads `openai/clip-vit-base-patch32`.
3. Let the notebook finish the full collection after the sample preview. It creates one 512-dimensional, L2-normalized vector per image and checks that the exported text encoder works on the CPU.
4. Wait for `CPU check OK`, then open **Files** in Colab. Download both archives from `/content/` before the runtime expires.

| Download | Contents |
| --- | --- |
| `coco_data.zip` | 5,000 JPEGs, `embeddings.npy`, `metadata.json`, and `manifest.json` |
| `clip_text.zip` | The local CLIP text encoder and tokenizer |

`sample.zip` contains only the first batch. Skip it when reproducing the full demo. Keep both full archives from the same run.

## 2. Prepare the local project

The commands below use **Windows PowerShell**, Python **3.12 x64**, and Node.js **22.12 or later** with npm. Run them from the repository root, the directory containing `backend/`, `frontend/`, and `requirements.txt`.

If you have not downloaded the source yet, run these commands from the parent directory.

```powershell
git clone https://github.com/cgk1401/cs419-interactive-media-search.git
Set-Location cs419-interactive-media-search
```

Place both downloaded ZIP files beside `README.md`. On a fresh checkout, run the following commands once.

```powershell
Expand-Archive -LiteralPath .\coco_data.zip -DestinationPath .
Expand-Archive -LiteralPath .\clip_text.zip -DestinationPath .
```

Both archives already contain a `data/` directory. Extracting them into `data/` would create an extra directory level. Check the resulting layout.

```text
data/
├── images/            # 5,000 JPEG files
├── text_encoder/      # model.safetensors, config and tokenizer files
├── embeddings.npy
├── manifest.json
└── metadata.json
```

```powershell
(Get-Content .\data\manifest.json -Raw | ConvertFrom-Json).count
(Get-ChildItem .\data\images -File -Filter *.jpg).Count
Test-Path .\data\text_encoder\model.safetensors
```

The expected values are `5000`, `5000`, and `True`.

## 3. Install dependencies and verify retrieval

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
node --version
npm.cmd --prefix frontend ci
```

The notebook installs its own dependencies. Use [requirements.txt](requirements.txt) for the local application and the committed npm lockfile for the frontend. Calling the virtual environment's Python directly avoids a separate activation step.

Run a text search before starting either server.

```powershell
.\.venv\Scripts\python.exe -m backend.retrieval "a dog outdoors" -k 5
```

The command prints five ranked COCO IDs, cosine scores, and image paths. The reference export returns **377575** first. See [Reproduce the six searches](#5-reproduce-the-six-searches) for the other reference results.

## 4. Start the application

Open two PowerShell terminals in the repository root. Keep both running while using the site.

### Terminal 1 · FastAPI

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Wait for `Application startup complete.` Open [the health endpoint](http://127.0.0.1:8000/health) and check that `status` is `ok`, `device` is `cpu`, and `total_images` is `5000`.

### Terminal 2 · React and Vite

```powershell
npm.cmd --prefix frontend run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). The footer should show **Backend connected**.

1. Enter `a dog outdoors` and select **Search**. Open a result and select **Find similar**.
2. Add `on the beach` to the reference photo. Set the image weight to 40% and the text weight to 60%.
3. Mark relevant photos with a thumbs-up and unwanted photos with a thumbs-down. Select **Refine** to rerank. **Reset** removes the ratings. The heart saves a favorite without changing the ranking.

Press `Ctrl+C` in each terminal to stop the application.

## 5. Reproduce the six searches

For exact inputs, open [Swagger UI](http://127.0.0.1:8000/docs), expand **POST /search**, select **Try it out**, and replace the request body with one row below. Select **Execute** and compare `results[0].id` with the last column. Each row is an independent request.

| Search | JSON request body | Expected first ID |
| --- | --- | ---: |
| Text | `{"text":"a dog outdoors"}` | 377575 |
| Find similar | `{"reference_ids":[377575]}` | 149568 |
| Multiple references | `{"reference_ids":[377575,149568,90003]}` | 364636 |
| Combined | `{"reference_ids":[377575],"text":"on the beach","image_weight":0.4}` | 355905 |
| Negative text | `{"text":"a blue car","negative_text":"train"}` | 135410 |
| Relevance feedback | `{"text":"a blue car","negative_text":"train","positive_ids":[263594],"negative_ids":[347544,534673]}` | 263594 |

These IDs come from [the COCO regression tests](tests/test_coco.py). They check reproducibility for the demo export, not retrieval accuracy. The reference export used model revision `3d74acf9a28c67741b2f4f2ea7635f0aaf6f0268`. The notebook records the revision it actually loads in `data/manifest.json`. If rankings differ, compare the revision, dataset size, reference IDs, and weights first.

## 6. Run automated checks

Run these commands from the repository root. The Python tests start the API in process. The full COCO checks are skipped if the 5,000-image manifest is missing or has a different count.

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
npm.cmd --prefix frontend run build
```

To run only the full-data checks, use `.\.venv\Scripts\python.exe -m pytest -q -m coco`. For browser tests, start both servers from step 4 and run the following command in a third terminal with Microsoft Edge installed.

```powershell
npm.cmd --prefix frontend run test:e2e
```

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| COCO download fails in Colab | Upload the original `val2017.zip` to `/content/coco_work/val2017.zip` and rerun the download cell and all following cells. |
| Backend cannot find the index or model | Check the paths in step 2. Look for accidental `data/data/` nesting or a missing `clip_text.zip` export. |
| `py` is unavailable | If Python 3.12 is on your PATH, check `python --version` and run `python -m venv .venv`. |
| Browser cannot connect | Check the health endpoint first. Use ports 8000 and 5173, then select **Retry**. Vite requires port 5173 to be free. |
| Search returns `TEXT_TOO_LONG` | Shorten the description and submit it again. |
