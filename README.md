# CS419 · Luma — Tìm kiếm ảnh tương tác

Luma tìm ảnh trong COCO 2017 Validation bằng mô tả tiếng Anh, một hoặc nhiều ảnh tham chiếu, hoặc cả hai. Bạn có thể điều chỉnh tỷ lệ ảnh và chữ, giảm ưu tiên một khái niệm, đánh giá kết quả rồi xếp hạng lại. Luma lưu lịch sử và ảnh yêu thích trong trình duyệt.

**[Hướng dẫn chạy giao diện và kiểm thử](FRONTEND_RUN.md)** gồm cách cài đặt từ đầu, chuẩn bị dữ liệu và mở hai server. Nếu đã cài môi trường và có đủ dữ liệu, chạy mỗi lệnh sau trong một cửa sổ PowerShell tại thư mục gốc.

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

```powershell
npm.cmd --prefix frontend run dev
```

Mở [Luma](http://127.0.0.1:5173/) và thử `a dog outdoors`. Giao diện dùng React, TypeScript và Vite. FastAPI xếp hạng bằng CLIP ViT-B/32 trên CPU và dùng Rocchio cho phản hồi liên quan. Xem [Swagger UI](http://127.0.0.1:8000/docs) để thử API riêng.

## Chạy backend và công cụ dòng lệnh

Mở **PowerShell** tại thư mục chứa `README.md`. Nếu đã có môi trường `.venv`, thư viện và dữ liệu, [chuyển thẳng đến phần 2](#chay).

## 1. Cài đặt lần đầu

**Bước 1. Tạo môi trường ảo** bằng Python 3.12 (64-bit).

```powershell
py -3.12 -m venv .venv
```

Nếu lệnh trên không tìm thấy Python 3.12 và máy đã cài uv, dùng lệnh sau để thay thế.

```powershell
uv venv --python 3.12 --seed .venv
```

**Bước 2. Kích hoạt môi trường ảo.**

```powershell
.\.venv\Scripts\Activate.ps1
```

Khi thấy `(.venv)` ở đầu dòng lệnh, bạn có thể dùng `python` và `pip` trong môi trường này.

**Bước 3. Cài thư viện.** Lần đầu cần kết nối Internet.

```powershell
python -m pip install -r requirements.txt
```

**Bước 4. Chuẩn bị dữ liệu.** Bỏ qua bước này nếu đã có đủ ảnh, embedding và model trong `data/`.

1. Mở [precompute_coco.ipynb](notebooks/precompute_coco.ipynb) trên Google Colab và chạy tất cả các ô nếu chưa có hai file ZIP.
2. Tải `coco_data.zip` và `clip_text.zip` về máy.
3. Giải nén cả hai vào thư mục chứa `README.md`. Hai file ZIP đã có sẵn thư mục `data/` bên trong.

Sau khi giải nén, kiểm tra trong `data/` có hai thư mục `images/`, `text_encoder/` và ba file `embeddings.npy`, `metadata.json`, `manifest.json`.

<a id="chay"></a>

## 2. Chạy tìm kiếm (F01)

**Bước 1. Kích hoạt môi trường ảo** mỗi khi mở PowerShell mới. Nếu đã thấy `(.venv)`, chuyển sang bước 2.

```powershell
.\.venv\Scripts\Activate.ps1
```

**Bước 2. Nhập câu tìm kiếm.** Thay `"a dog outdoors"` bằng mô tả của bạn và thay `5` bằng số ảnh muốn tìm.

```powershell
python backend/retrieval.py "a dog outdoors" --top-k 5 --preview
```

Terminal sẽ hiển thị thứ hạng, ID ảnh, điểm tương đồng và đường dẫn ảnh. Với bộ 5.000 ảnh, câu mẫu trên cho kết quả đầu tiên là ảnh có ID `377575`.

**Bước 3. Mở ảnh kết quả.**

```powershell
Invoke-Item .\data\f01_preview.jpg
```

Tùy chọn `--preview` tạo ảnh tổng hợp tối đa 20 kết quả đầu tiên. Mỗi lần tìm mới có `--preview` sẽ ghi đè file này.

## 3. Tìm nhiều lần liên tiếp (tùy chọn)

Sau khi kích hoạt môi trường, chạy lệnh sau để chỉ nạp model một lần.

```powershell
python backend/retrieval.py -k 10 --preview
```

Khi thấy `Query (type :q to quit)>`, nhập một câu như `a red car` rồi nhấn Enter. Mở lại `data/f01_preview.jpg` trong File Explorer để xem kết quả mới nhất. Nhập `:q` rồi nhấn Enter để thoát.

## 4. Tìm ảnh tương tự (F02 · Find Similar)

**Bước 1. Chọn ảnh tham chiếu.** Lấy số ở cột `Image ID` của kết quả F01, ví dụ `377575`. Không dùng số thứ tự ở cột `Rank`.

**Bước 2. Tìm 5 ảnh tương tự.** Chạy trong PowerShell sau khi kích hoạt môi trường.

```powershell
python backend/retrieval.py --image-id 377575 --top-k 5 --preview
```

Nếu đang ở chế độ tìm liên tục của phần 3, chỉ cần nhập `:similar 377575` tại dòng `Query`. Bạn có thể dùng tiếp ID của bất kỳ kết quả nào.

**Bước 3. Mở ảnh kết quả.**

```powershell
Invoke-Item .\data\f02_preview.jpg
```

Ảnh tham chiếu nằm ở trên để so sánh. Các ảnh bên dưới được xếp theo độ tương đồng giảm dần và không bao gồm ảnh tham chiếu. F02 dùng vector đã có trong kho, không cần nạp model khi chạy riêng.

## 5. Tìm bằng nhiều ảnh (F03 · Multi-Image Search)

**Bước 1. Chọn các ảnh tham chiếu.** Lấy các số ở cột `Image ID` từ F01 hoặc F02. Ví dụ dưới đây dùng ba ảnh chó.

**Bước 2. Tìm 5 ảnh gần với cả nhóm.** Sau khi kích hoạt môi trường, nhập các ID cách nhau bằng dấu cách.

```powershell
python backend/retrieval.py --image-ids 377575 149568 90003 --top-k 5 --preview
```

Nếu đang ở chế độ tìm liên tục, nhập trực tiếp tại dòng `Query`.

```text
:multi 377575 149568 90003
```

**Bước 3. Mở ảnh kết quả.**

```powershell
Invoke-Item .\data\f03_preview.jpg
```

Phần nền tối hiển thị ảnh tham chiếu, phần nền trắng hiển thị kết quả. Mỗi phần hiển thị tối đa 20 ảnh. Hệ thống lấy trung bình các vector ảnh tham chiếu, chuẩn hóa L2 rồi xếp hạng theo cosine similarity. Mỗi ID chỉ đóng góp một lần. Các ảnh đã chọn không xuất hiện trong kết quả. Nếu chỉ chọn một ID, thứ hạng giống F02.

## 6. Tìm bằng ảnh và mô tả (F04 · Combined Search)

**Bước 1. Chọn ảnh và thêm mô tả.** Sau khi kích hoạt môi trường, thử tìm ảnh gần với ảnh chó có ID `377575` và mô tả “on the beach”.

```powershell
python backend/retrieval.py "on the beach" --image-id 377575 --image-weight 0.4 -k 5 --preview
```

Để dùng nhiều ảnh, đặt mô tả trước `--image-ids` và cách các ID bằng dấu cách.

```powershell
python backend/retrieval.py "on the beach" --image-ids 377575 149568 --image-weight 0.4 -k 5 --preview
```

**Bước 2. Xem kết quả.** Mỗi lần chạy với `--preview` sẽ thay ảnh xem trước của F04.

```powershell
Invoke-Item .\data\f04_preview.jpg
```

**Bước 3. Thử thay đổi trọng số** mà không nạp lại model. Mở chế độ tìm liên tục.

```powershell
python backend/retrieval.py -k 5 --preview
```

Nhập từng dòng sau tại dấu nhắc `Query`. Mở lại ảnh xem trước sau mỗi lần đổi trọng số để so sánh.

```text
:combine 377575 149568 | on the beach
:weight 0.25
:weight 0.75
:q
```

| Trọng số ảnh | Kết quả                                                                        |
| --------------- | -------------------------------------------------------------------------------- |
| 0               | Chỉ dùng chữ như F01. Ảnh tham chiếu có thể xuất hiện trong kết quả. |
| 0.4             | 40% ảnh và 60% chữ                                                            |
| 0.5             | Cân bằng ảnh và chữ, mặc định khi không chỉ định trọng số          |
| 1               | Chỉ dùng ảnh như F02 hoặc F03                                               |

Khi trọng số ảnh lớn hơn 0, hệ thống loại ảnh tham chiếu khỏi kết quả. Phép trộn vector tìm ảnh có sẵn trong kho, không chỉnh sửa ảnh gốc.

## 7. Giảm ưu tiên theo từ khóa (F05 · Negative Search)

**Bước 1. Tìm ảnh chó và giảm ưu tiên ảnh có cỏ.** Sau khi kích hoạt môi trường, thêm `--negative` vào lệnh tìm kiếm.

```powershell
python backend/retrieval.py "a dog" --negative "grass" -k 5 --preview
```

**Bước 2. Mở kết quả.**

```powershell
Invoke-Item .\data\f05_preview.jpg
```

**Bước 3. So sánh trước và sau trong cùng một phiên.**

```powershell
python backend/retrieval.py -k 5 --preview
```

Nhập từng dòng tại dấu nhắc `Query` và so sánh cột `Image ID`.

```text
a dog
:negative grass
:clear-negative
:q
```

Lệnh `:negative` thay cụm từ âm hiện tại. Lệnh `:clear-negative` khôi phục truy vấn chính và ghi ảnh xem trước vào file F01–F04 tương ứng. Đổi trọng số bằng `:weight` giữ lại từ âm. Bắt đầu truy vấn mới sẽ xóa từ âm.

Có thể dùng F05 với ảnh tham chiếu hoặc kết hợp cả ảnh và chữ. Ví dụ sau ưu tiên chó ở bãi biển và giảm ưu tiên ảnh có người.

```powershell
python backend/retrieval.py "on the beach" --image-ids 377575 149568 --image-weight 0.4 --negative "people" -k 5 --preview
```

Hệ thống trừ 0,3 lần vector của cụm từ âm khỏi vector truy vấn chính rồi chuẩn hóa L2. Đây là cách điều chỉnh thứ hạng, nên kết quả vẫn có thể chứa đối tượng muốn tránh.

## 8. Tinh chỉnh bằng phản hồi (F06 · Relevance Feedback)

**Bước 1. Mở chế độ tìm liên tục** sau khi kích hoạt môi trường.

```powershell
python backend/retrieval.py -k 5 --preview
```

**Bước 2. Tìm và đánh giá ảnh.** Nhập từng dòng ở dấu nhắc `Query`. Ví dụ này dùng ID từ COCO val2017 đầy đủ.

```text
a blue car
:negative train
:like 263594
:dislike 347544 534673
:refine
```

Ảnh 263594 là ô tô, hai ảnh còn lại là xe buýt. Khi thử câu khác, chọn ID ở cột `Image ID` của chính lượt tìm đó. Chỉ khi nhập `:refine` thì thứ hạng mới thay đổi.

**Bước 3. So sánh kết quả.** Mở `data/f05_preview.jpg` và `data/f06_preview.jpg` trong File Explorer. Thử tiếp các lệnh sau tại dấu nhắc `Query`.

| Lệnh                      | Tác dụng                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------ |
| `:like 263594`           | Đánh dấu phù hợp. Nhập lại để bỏ chọn                                                 |
| `:dislike 347544 534673` | Đánh dấu chưa phù hợp. Nếu ảnh đã được thích, ảnh sẽ chuyển nhóm               |
| `:refine`                | Xếp hạng lại từ truy vấn gốc và các đánh giá hiện tại                               |
| `:undo` / `:redo`      | Lùi hoặc tiến một bước trong lịch sử phản hồi đã áp dụng của truy vấn hiện tại |
| `:reset`                 | Xóa phản hồi, giữ nguyên truy vấn, ảnh tham chiếu, trọng số và từ khóa âm          |
| `:q`                     | Thoát về PowerShell                                                                            |

Khi không còn đánh giá, chương trình ghi preview vào file F01–F05 tương ứng. Đổi truy vấn, trọng số hoặc từ khóa âm sẽ bắt đầu lịch sử phản hồi mới.

**Chạy nhanh bằng một lệnh** nếu đã biết các ID cần đánh giá.

```powershell
python backend/retrieval.py "a blue car" --negative train --like 263594 --dislike 347544 534673 -k 5 --preview
Invoke-Item .\data\f06_preview.jpg
```

Rocchio cộng 0,6 lần vector trung bình của nhóm phù hợp và trừ 0,2 lần vector trung bình của nhóm chưa phù hợp, sau đó chuẩn hóa L2. Nhóm trống được bỏ qua. Ảnh đã đánh giá vẫn có thể xuất hiện trong kết quả. F06 dùng được với F01–F05.

## 9. Khởi động backend và kiểm tra trạng thái (B01)

**Bước 1. Kích hoạt môi trường ảo** trong PowerShell tại thư mục gốc project. Nếu đã thấy `(.venv)`, chuyển sang bước 2.

```powershell
.\.venv\Scripts\Activate.ps1
```

**Bước 2. Chạy server FastAPI.**

```powershell
python -m uvicorn backend.main:app --reload
```

Chờ dòng `Application startup complete.` rồi giữ cửa sổ này mở. Mỗi lần khởi động hoặc tự tải lại sau khi sửa code, server nạp Text Encoder và chỉ mục ảnh một lần.

**Bước 3. Kiểm tra trên trình duyệt.** Mở [http://127.0.0.1:8000/health](http://127.0.0.1:8000/health). Với bộ COCO val2017 đầy đủ, kết quả dự kiến là

```json
{
  "status": "ok",
  "model": "openai/clip-vit-base-patch32",
  "device": "cpu",
  "total_images": 5000
}
```

Bạn cũng có thể mở [Swagger UI](http://127.0.0.1:8000/docs), chọn **GET /health → Try it out → Execute**. B01 chỉ có API kiểm tra trạng thái. Các lệnh tìm kiếm F01–F06 vẫn chạy trong terminal.

**Bước 4. Dừng server** bằng `Ctrl+C` trong cửa sổ đã chạy Uvicorn.

## 10. Duyệt danh sách ảnh (B02)

**Bước 1. Khởi động server** theo mục 9 nếu chưa chạy. Nếu đã bật server, giữ nguyên cửa sổ PowerShell.

**Bước 2. Mở hai trang sau trong trình duyệt.**

- [24 ảnh đầu tiên](http://127.0.0.1:8000/images?offset=0&limit=24)
- [24 ảnh tiếp theo](http://127.0.0.1:8000/images?offset=24&limit=24)

Trình duyệt hiển thị danh sách JSON. Mỗi phần tử trong `results` có ID ảnh, đường dẫn ảnh gốc (`image_url`) và đường dẫn ảnh thu nhỏ (`thumbnail_url`).

| Trường | Ý nghĩa |
| --- | --- |
| `offset` | Số ảnh bỏ qua từ đầu danh sách, mặc định 0 |
| `limit` | Số ảnh tối đa mỗi lần lấy, mặc định 24, cho phép từ 1 đến 100 |
| `total` | Tổng số ảnh trong chỉ mục |
| `has_more` | Còn ảnh để tải tiếp hay không |

Khi `has_more` là `true`, cộng số ảnh vừa nhận vào `offset` để lấy trang tiếp theo. Với bộ 5.000 ảnh, [trang cuối](http://127.0.0.1:8000/images?offset=4992&limit=24) còn 8 ảnh.

## 11. Xem ảnh theo ID (B03)

**Bước 1.** Chọn một `id` trong danh sách ở mục 10. Ví dụ ảnh đầu tiên có ID `139`.

**Bước 2.** Mở một trong hai đường dẫn sau. Thay `139` bằng ID khác để xem ảnh tương ứng.

- [Ảnh gốc](http://127.0.0.1:8000/images/139)
- [Ảnh thu nhỏ](http://127.0.0.1:8000/images/139?size=thumb) giữ nguyên tỷ lệ, mỗi chiều tối đa 320 pixel.

API trả về JPEG trực tiếp. ID không tồn tại trả về HTTP 404. Tham số không hợp lệ như `limit=0` hoặc `size=small` trả về HTTP 422.

## 12. Tìm ảnh bằng văn bản qua API (B04.1)

**Bước 1.** Chạy server theo mục 9 và mở [Swagger UI](http://127.0.0.1:8000/docs). Nếu server đang chạy với `--reload`, đợi đến khi thấy `Application startup complete.`.

**Bước 2.** Chọn **POST /search → Try it out**. Dán nội dung sau vào ô **Request body** rồi nhấn **Execute**.

```json
{
  "text": "a dog outdoors",
  "offset": 0,
  "limit": 5
}
```

**Bước 3.** Xem **Response body**. Danh sách `results` được xếp theo điểm cosine `score` giảm dần. Với bộ COCO val2017 đầy đủ, ảnh đầu tiên có ID `377575`. Mở [ảnh gốc](http://127.0.0.1:8000/images/377575) hoặc [ảnh thu nhỏ](http://127.0.0.1:8000/images/377575?size=thumb) để kiểm tra.

**Bước 4.** Đổi `offset` thành `5`, giữ nguyên câu tìm và nhấn **Execute** để xem các kết quả hạng 6–10. Khi đổi câu tìm, đặt lại `offset` về `0`.

- `text` bắt buộc có nội dung. Nếu chỉ gửi trường này, API trả về tối đa 24 ảnh đầu tiên.
- `total` là số ảnh trong kho được xếp hạng. API chưa áp dụng ngưỡng điểm tương đồng.
- `search_time_ms` là thời gian xử lý truy vấn và lấy trang kết quả trên server, chưa tính thời gian tải ảnh.

**Thử bằng PowerShell** trong cửa sổ thứ hai nếu muốn xem kết quả dạng bảng.

```powershell
$body = @{ text = "a blue car"; offset = 0; limit = 5 } | ConvertTo-Json
$response = Invoke-RestMethod -Uri "http://127.0.0.1:8000/search" -Method Post -ContentType "application/json" -Body $body
$response.results | Format-Table id, score, image_url, thumbnail_url
```

## 13. Tìm bằng một hoặc nhiều ảnh qua API (B04.2)

**Bước 1.** Chạy server theo mục 9. Mở [Swagger UI](http://127.0.0.1:8000/docs) và chọn **POST /search → Try it out**. Chọn ví dụ F02 hoặc F03 trong danh sách **Examples**, hoặc thay toàn bộ nội dung **Request body** bằng một trong hai mẫu dưới đây.

**Bước 2. Thử một ảnh (F02).** Nhấn **Execute** để tìm 5 ảnh tương tự ảnh chó có ID `377575`.

```json
{
  "reference_ids": [377575],
  "offset": 0,
  "limit": 5
}
```

**Bước 3. Thử nhiều ảnh (F03).** Thay nội dung bằng mẫu sau và nhấn **Execute** lần nữa.

```json
{
  "reference_ids": [377575, 149568, 90003],
  "offset": 0,
  "limit": 5
}
```

Hệ thống lấy trung bình các vector ảnh đã chọn, chuẩn hóa L2 và xếp hạng theo cosine similarity. Mỗi ID chỉ được tính một lần. Dùng trường `id` từ [danh sách ảnh](http://127.0.0.1:8000/images) hoặc kết quả tìm kiếm trước.

**Bước 4. Kiểm tra kết quả.** Với bộ COCO đầy đủ, `total` là 4.999 ở F02 và 4.997 ở F03 do ảnh tham chiếu đã được loại trước khi chia trang. Đổi `offset` thành 5 để xem hạng 6–10.

Nếu cả `text` và `reference_ids` đều trống, API trả về HTTP 422. ID không tồn tại trả về HTTP 404. Khi gửi cả chữ và ảnh, API dùng tìm kiếm kết hợp ở mục 14.

## 14. Kết hợp ảnh và văn bản qua API (B04.3)

**Bước 1.** Chạy server theo mục 9. Mở [Swagger UI](http://127.0.0.1:8000/docs), chọn **POST /search → Try it out**.

**Bước 2.** Chọn ví dụ **F04 - Image and text** hoặc dán JSON sau vào **Request body**. Nhấn **Execute** để tìm ảnh gần với ảnh chó có ID `377575` và mô tả “on the beach”.

```json
{
  "text": "on the beach",
  "reference_ids": [377575],
  "image_weight": 0.4,
  "offset": 0,
  "limit": 5
}
```

**Bước 3.** Thử đổi `image_weight` rồi nhấn **Execute** để so sánh thứ hạng. Khi chỉ tìm bằng chữ hoặc chỉ bằng ID ảnh, bỏ trường này khỏi JSON.

| `image_weight` | Ý nghĩa |
| --- | --- |
| 0 | Chỉ dùng chữ như F01. Ảnh tham chiếu có thể xuất hiện trong kết quả |
| 0.4 | 40% ảnh và 60% chữ |
| 0.5 | Mặc định khi gửi cả ảnh và chữ nhưng bỏ qua trọng số |
| 1 | Chỉ dùng ảnh như F02 hoặc F03 |

**Bước 4.** Chọn **F04 - Multiple images and text** để thử với nhiều ảnh. Hệ thống chuẩn hóa vector trung bình của nhóm ảnh trước khi kết hợp với mô tả.

```json
{
  "text": "on the beach",
  "reference_ids": [377575, 149568],
  "limit": 5
}
```

Khi trọng số ảnh lớn hơn 0, mỗi ID tham chiếu được loại khỏi kết quả đúng một lần trước khi phân trang. Trọng số ngoài khoảng 0–1 trả về HTTP 422.

## 15. Giảm ưu tiên theo từ khóa qua API (B04.4)

**Bước 1.** Chạy server theo mục 9, mở [Swagger UI](http://127.0.0.1:8000/docs) rồi chọn **POST /search → Try it out**. Dán truy vấn sau và nhấn **Execute**. Ghi lại ID của hai ảnh đầu.

```json
{
  "text": "a blue car",
  "limit": 5
}
```

**Bước 2.** Chọn ví dụ **F05 - Negative text** hoặc thay nội dung bằng mẫu sau rồi nhấn **Execute**.

```json
{
  "text": "a blue car",
  "negative_text": "train",
  "limit": 5
}
```

**Bước 3.** So sánh thứ hạng. Thử tăng `limit` lên 20 để tìm lại hai ảnh tàu. Trường `negative_text` làm giảm ưu tiên ảnh liên quan đến cụm từ này nên `total` vẫn giữ nguyên. Xóa trường này hoặc đặt thành chuỗi rỗng để khôi phục kết quả ban đầu.

Bạn cũng có thể thêm `negative_text` vào truy vấn bằng ảnh hoặc truy vấn kết hợp. Ví dụ **F05 - Combined search with negative text** dùng hai ảnh chó và giảm ưu tiên ảnh có người.

```json
{
  "reference_ids": [377575, 149568],
  "text": "on the beach",
  "image_weight": 0.4,
  "negative_text": "people",
  "limit": 5
}
```

Khi chuyển trang, giữ nguyên `negative_text` và chỉ thay `offset`. Gửi riêng `negative_text` mà thiếu cả mô tả chính lẫn ảnh tham chiếu sẽ nhận HTTP 422.

## 16. Tinh chỉnh bằng phản hồi qua API (B04.5)

**Bước 1.** Chạy server theo mục 9. Mở [Swagger UI](http://127.0.0.1:8000/docs), chọn **POST /search → Try it out**. Chọn ví dụ **F05 - Negative text** rồi nhấn **Execute** để xem thứ hạng ban đầu.

**Bước 2.** Chọn **F06 - Relevance feedback** hoặc dán JSON bên dưới. Ví dụ đánh dấu [ô tô 263594](http://127.0.0.1:8000/images/263594) là phù hợp và hai xe buýt [347544](http://127.0.0.1:8000/images/347544), [534673](http://127.0.0.1:8000/images/534673) là chưa phù hợp.

```json
{
  "text": "a blue car",
  "negative_text": "train",
  "positive_ids": [263594],
  "negative_ids": [347544, 534673],
  "offset": 0,
  "limit": 5
}
```

**Bước 3.** Nhấn **Execute** rồi so sánh thứ hạng. Để quay lại F05, đặt cả hai danh sách thành `[]` và giữ nguyên `text` cùng `negative_text`.

| Trường | Ý nghĩa |
| --- | --- |
| `negative_text` | Cụm từ muốn giảm ưu tiên, áp dụng trước phản hồi |
| `positive_ids` | ID ảnh được đánh giá phù hợp |
| `negative_ids` | ID ảnh được đánh giá chưa phù hợp |

Có thể gửi riêng một nhóm hoặc cả hai cùng truy vấn F01–F05. Mỗi request cần gửi đầy đủ lựa chọn hiện tại, kể cả khi chuyển trang. Khi thay đổi đánh giá, đặt lại `offset` về 0.

Mỗi ID chỉ được tính một lần trong nhóm. ID xuất hiện ở cả hai nhóm trả về HTTP 422. ID không tồn tại trả về HTTP 404. Phản hồi thay đổi thứ hạng, không loại ảnh đã đánh giá khỏi kết quả.

## 17. Kiểm tra kết nối frontend và lỗi API (B05)

**Bước 1.** Khởi động backend theo mục 9. Khi chạy frontend, dùng một trong hai địa chỉ được phép đọc phản hồi qua CORS là `http://localhost:5173` và `http://127.0.0.1:5173`.

**Bước 2.** Mở PowerShell thứ hai để thử yêu cầu kiểm tra trước (preflight) mà trình duyệt gửi khi React gọi `POST /search` với JSON.

```powershell
$headers = @{
    Origin = "http://localhost:5173"
    "Access-Control-Request-Method" = "POST"
    "Access-Control-Request-Headers" = "Content-Type"
}
$result = Invoke-WebRequest -UseBasicParsing -Method Options -Uri "http://127.0.0.1:8000/search" -Headers $headers
$result.StatusCode
$result.Headers["Access-Control-Allow-Origin"]
```

Kết quả mong đợi là `200` và `http://localhost:5173`. Nếu đổi Origin sang cổng 5000, preflight sẽ trả HTTP 400. Phản hồi preflight do middleware CORS xử lý riêng.

**Bước 3.** Mở [Swagger UI](http://127.0.0.1:8000/docs), chọn **POST /search → Try it out** và thử đánh dấu cùng một ảnh vào hai nhóm.

```json
{
  "text": "a blue car",
  "positive_ids": [263594],
  "negative_ids": [263594]
}
```

Sau khi nhấn **Execute**, bạn sẽ nhận HTTP 422 cùng nội dung sau.

```json
{
  "error": {
    "code": "INVALID_FEEDBACK",
    "message": "An image cannot be both liked and disliked."
  }
}
```

Frontend có thể đọc `error.code` để xác định loại lỗi và `error.message` để hiển thị hướng dẫn.

| HTTP | Mã lỗi | Cách xử lý |
| --- | --- | --- |
| 404 | `IMAGE_NOT_FOUND` | Kiểm tra ID ảnh và file trong kho |
| 404 / 405 | `NOT_FOUND` / `METHOD_NOT_ALLOWED` | Kiểm tra đường dẫn và phương thức HTTP |
| 422 | `INVALID_REQUEST` | Kiểm tra kiểu dữ liệu, trường bắt buộc, trọng số và phân trang |
| 422 | `TEXT_TOO_LONG` | Rút ngắn trường được báo lỗi. Mỗi trường `text` và `negative_text` có tối đa 77 token CLIP, gồm cả token đặc biệt |
| 422 | `INVALID_QUERY` | Thử nhóm ảnh khác hoặc điều chỉnh trọng số |
| 422 | `INVALID_FEEDBACK` | Bỏ ID trùng giữa hai nhóm đánh giá |
| 500 | `INTERNAL_SERVER_ERROR` | Kiểm tra log trong terminal chạy backend |

## 18. Kiểm thử tự động bằng pytest

**Bước 1.** Mở PowerShell tại thư mục gốc project, kích hoạt môi trường và cài thư viện kiểm thử. Chỉ cần cài một lần cho mỗi môi trường. File `requirements-dev.txt` đã bao gồm `requirements.txt`.

```powershell
.\.venv\Scripts\Activate.ps1
python -m pip install -r requirements-dev.txt
```

**Bước 2.** Chạy toàn bộ bài kiểm thử. Pytest gọi trực tiếp ứng dụng FastAPI qua TestClient nên không cần bật Uvicorn hay mở Swagger UI.

```powershell
python -m pytest -q -rs
```

**Bước 3.** Xem dòng cuối. `passed` là số bài đạt, `failed` là số bài không đạt, `skipped` là số bài bỏ qua. Nếu thiếu manifest hoặc đang dùng bộ mẫu 64 ảnh, nhóm COCO sẽ bỏ qua và in lý do. Muốn kiểm tra đủ F01–F06 trên CLIP thật, chuẩn bị cả hai gói dữ liệu theo mục 1.

| Mục đích | Lệnh |
| --- | --- |
| Kiểm tra nhanh API với 5 ảnh tạm và vector mẫu, không cần tải COCO | `python -m pytest -q -m "not coco"` |
| Kiểm tra CLIP thật, Top-1 của F01–F06 và các ví dụ Swagger trên COCO val2017 | `python -m pytest -v -m coco` |
| Xem tên và trạng thái từng bài | `python -m pytest -v` |

Các ID Top-1 trong `tests/test_coco.py` là kết quả tham chiếu cho bộ dữ liệu và checkpoint hiện tại. Nếu đổi dataset hoặc model, hãy kiểm tra lại kết quả trước khi cập nhật các ID này.
