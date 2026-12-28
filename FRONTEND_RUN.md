# CS419 · Hướng dẫn chạy Luma

Mở **hai cửa sổ PowerShell tại thư mục gốc** chứa `frontend/`, `backend/` và `requirements.txt`. Nếu vừa clone dự án, làm mục 1 trước. Nếu đã cài đặt, chuyển thẳng đến mục 2.

**Luma** tìm ảnh COCO bằng chữ, ảnh hoặc cả hai. Nhập `a dog outdoors` rồi nhấn Enter hoặc Search. Chọn ảnh để mở bản gốc, nhấn dấu cộng để thêm ảnh tham chiếu hoặc chọn trái tim để lưu ảnh. Load More tải thêm tối đa 24 ảnh. Xem [hai luồng dùng thử](#demo) để thử tìm kiếm kết hợp và xếp hạng lại.

## 1. Cài đặt lần đầu

**Frontend.** Cài Node.js kèm npm. Vite trong dự án yêu cầu Node.js 20.x từ 20.19.0 hoặc từ 22.12.0 trở lên. Kiểm tra phiên bản rồi cài các gói trong [frontend/package.json](frontend/package.json).

```powershell
node --version
npm.cmd --version
npm.cmd --prefix frontend install
```

Cần kết nối Internet nếu máy chưa có các gói trong cache. Chạy lại lệnh cài đặt khi danh sách thư viện thay đổi. Không cần kích hoạt môi trường Python để chạy frontend.

**Backend.** Nếu chưa có `.venv` và dữ liệu, làm mục 1 trong `BACKEND_RUN.md` nếu có sẵn trên máy. Với bản clone chỉ có mã nguồn, tạo môi trường Python 3.12 và cài thư viện như sau.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

Chạy [precompute_coco.ipynb](notebooks/precompute_coco.ipynb) trên Colab nếu chưa có dữ liệu. Giải nén `coco_data.zip` và `clip_text.zip` ngay ở thư mục gốc. Kiểm tra trong `data/` có `images/`, `text_encoder/`, `embeddings.npy`, `metadata.json` và `manifest.json`.

## 2. Chạy ứng dụng

**Cửa sổ 1 — FastAPI**

```powershell
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --reload
```

Chờ `Application startup complete.` rồi mở [trạng thái API](http://127.0.0.1:8000/health). Kiểm tra `status` là `ok` và `total_images` khớp với số ảnh đã lập chỉ mục. Có thể thử riêng các API tại [Swagger UI](http://127.0.0.1:8000/docs).

**Cửa sổ 2 — React và Vite**

```powershell
npm.cmd --prefix frontend run dev
```

Mở [Luma](http://127.0.0.1:5173/). Chân trang sẽ hiện **Backend connected**, tên model, thiết bị và số ảnh. Nếu đã mở trang trước khi API sẵn sàng, nhấn **Retry** ở chân trang và **Retry photos** ở lưới ảnh. Giữ cả hai cửa sổ mở trong lúc dùng và nhấn `Ctrl+C` ở từng cửa sổ để dừng.

## 3. Kiểm tra FE00–FE07

| Mốc | Cách thử | Kết quả mong đợi |
| --- | --- | --- |
| FE00 | Nếu có `data/FE00.html`, mở trực tiếp để đối chiếu thiết kế. | Bản mẫu cục bộ dùng ảnh COCO. Trang React dùng API và dữ liệu thật. |
| FE01 | Mở Luma khi API tắt, bật lại API rồi nhấn Retry. | Thông báo lỗi chuyển sang Backend connected. |
| FE02 | Nhấn Tab giữa các nút, rê chuột lên Search và đổi trang. | Thấy viền focus, màu hover và mục điều hướng đang chọn. Mở kết quả tìm kiếm để thử các nút đánh giá. |
| FE03 | Chọn Favorites → History → Explore. Thử ở 390 px và 1200 px. | Tiêu đề đổi đúng trang, các nút không tràn ngang. Favorites và History hiển thị dữ liệu đã lưu hoặc thông báo danh sách trống. |
| FE03 | Gửi ô trống, sau đó nhập `blue car` và nhấn Enter. Đổi thành `mountains` rồi nhấn Search. | Ô trống không chuyển trang. Trang kết quả giữ ô tìm kiếm và cập nhật tiêu đề theo truy vấn vừa gửi. |
| FE03 | Quay lại Explore và chọn gợi ý `surfing`. | Ô tìm kiếm và tiêu đề hiển thị đúng cụm từ đã chọn. |
| FE04 | Mở Explore rồi nhấn Load More. Trong DevTools → Network, lọc theo `images?`. | Với bộ COCO 5.000 ảnh, số ảnh tăng từ 24 lên 48. Hai lượt có offset 0 và 24. Ảnh đã tải giữ nguyên thứ tự và các URL ảnh dùng `?size=thumb`. |
| FE04 | Ngắt kết nối trong DevTools rồi nhấn Load More. Bật lại mạng và chọn Retry photos. | Các ảnh trước đó vẫn còn. Trang lỗi được tải lại đúng offset. Khi API trả `has_more=false`, nút Load More biến mất. |
| FE05 | Chọn ảnh thứ 30 sau khi tải thêm. Nhấn Zoom in, cuộn để xem chi tiết rồi nhấn Zoom out. | Preview tải ảnh gốc qua `GET /images/{id}`. Ảnh ban đầu hiển thị trọn khung, có thể phóng to 2 lần. |
| FE05 | Dùng nút trước/sau hoặc phím ← và →. Nhấn Esc hoặc nút đóng. | Chỉ chuyển trong danh sách đã tải. Mỗi ảnh mới trở về mức zoom ban đầu. Sau khi đóng, focus và vị trí cuộn trở về ảnh đã mở. |
| FE06 | Tải lại trang để xóa cache kết quả, mở DevTools → Network và lọc theo `search`. Tìm `a dog outdoors` bằng Enter rồi nhấn Load More. | Hai yêu cầu POST có cùng `text`, `limit=24`, lần lượt dùng `offset=0` và `offset=24`. Thứ tự ảnh khớp với `results` trong phản hồi. |
| FE06 | Đổi mô tả thành `a blue car` và nhấn Search. | Danh sách cũ được thay bằng 24 ảnh đầu của truy vấn mới. Mở ảnh đầu tiên để đối chiếu ID với `results[0].id`. |
| FE06 | Nhập mô tả dài hơn giới hạn token của CLIP, sau đó rút ngắn và gửi lại. | Khi API trả `TEXT_TOO_LONG`, trang yêu cầu rút ngắn mô tả. Truy vấn hợp lệ tiếp theo vẫn hoạt động. |
| FE07 | Giới hạn tốc độ mạng trong DevTools. Tìm A rồi gửi B trước khi A hoàn tất. | Có khung chờ trong lúc tải. Sau khi cả hai yêu cầu kết thúc, tiêu đề và ảnh vẫn thuộc B. |
| FE07 | Chặn URL của một thumbnail hoặc ảnh gốc trong DevTools, tắt cache và mở lại ảnh. Bỏ chặn rồi nhấn Retry tại ảnh lỗi. | Chỉ ảnh bị lỗi cần tải lại. Các ảnh còn lại và thứ tự xếp hạng không đổi. |
| FE07 | Mô phỏng API trả `results: []`, `total: 0`, `has_more: false` ở trang đầu. | Explore hiện Reload collection. Trang tìm kiếm hiện No matching photos và gợi ý sửa mô tả. CLIP thường trả các ảnh gần nhất ngay cả khi truy vấn ít liên quan. |
| FE07 | Mô phỏng phản hồi chậm hơn 10 giây khi duyệt hoặc 30 giây khi tìm. | Trang báo hết thời gian chờ. Nhấn Retry photos để gửi lại đúng truy vấn và offset. |

Để kiểm tra TypeScript và tạo bản build trong `frontend/dist/`, chạy lệnh sau tại thư mục gốc. Lệnh này không khởi động server.

```powershell
npm.cmd --prefix frontend run build
```

## 4. Xử lý lỗi thường gặp

| Hiện tượng | Cách kiểm tra |
| --- | --- |
| PowerShell chặn `npm.ps1` | Dùng `npm.cmd` như các lệnh trên. |
| Không tìm thấy `package.json` hoặc `vite` | Kiểm tra `Test-Path .\frontend\package.json` trả về `True`, rồi cài lại theo mục 1. Nếu đang ở trong `frontend/`, bỏ `--prefix frontend`. |
| npm báo lỗi mạng hoặc `ENOTCACHED` | Kiểm tra kết nối bằng `npm.cmd ping` rồi thử lại khi truy cập được registry. |
| Cổng 5173 hoặc 8000 đang dùng | Kiểm tra bằng `Get-NetTCPConnection -LocalPort 5173,8000 -State Listen`. Nếu đúng server của dự án đang chạy, dùng lại. Vite bật `strictPort` nên không tự đổi cổng. |
| Retry vẫn báo lỗi | Mở `/health` ở mục 2. Nếu không phản hồi, xem log FastAPI và kiểm tra dữ liệu. Nếu API trả về đúng, mở DevTools → Network và xem request `health`. |
| Trình duyệt báo CORS | Dùng `http://127.0.0.1:5173` hoặc `http://localhost:5173`. Nếu đổi cổng, đối chiếu [vite.config.ts](frontend/vite.config.ts), [api.ts](frontend/src/api.ts) và `allow_origins` trong [main.py](backend/main.py). |

<a id="demo"></a>

## 5. Hai luồng dùng thử

### Tìm bằng nhiều ảnh và mô tả

1. Tìm `a dog outdoors`, mở một kết quả rồi chọn **Find similar**. Luma thay mô tả bằng ảnh vừa chọn.
2. Nhấn dấu cộng trên một kết quả để thêm ảnh thứ hai. Kiểm tra khay References. Nút × bỏ một ảnh, Clear all bỏ cả nhóm.
3. Nhập `on the beach`. Ban đầu ảnh và chữ có trọng số bằng nhau. Kéo thanh Image weight rồi dừng khoảng 200 ms để tìm lại. Tại 0% hệ thống dùng chữ, tại 100% hệ thống dùng ảnh.
4. Mở ảnh bất kỳ, phóng to, chuyển ảnh và nhấn Esc để về vị trí cũ.

### Xếp hạng lại bằng phản hồi

1. Tìm `a blue car`. Mở nút điều chỉnh bên cạnh Search, nhập `train` tại Reduce emphasis on rồi nhấn Search. Kết quả liên quan đến tàu bị giảm ưu tiên nhưng vẫn có thể xuất hiện.
2. Thử Like ảnh 263594, Dislike ảnh 347544 và 534673 nếu có. Nếu bộ dữ liệu khác, chọn một ảnh đúng và hai ảnh chưa đúng ý. Nhấn lại để bỏ đánh giá hoặc chọn nút đối diện để đổi nhóm.
3. Nhấn **Refine** để xếp hạng lại. Undo và Redo khôi phục danh sách đã tải trong phiên. Reset chỉ xóa đánh giá. Thay mô tả, ảnh hoặc trọng số sẽ bỏ phản hồi cũ.
4. Lưu ảnh bằng trái tim, tải lại trang rồi mở **Favorites**. Dấu cộng thêm ảnh đã lưu vào truy vấn. Trong **History**, chọn một lượt tìm để chạy lại, dùng biểu tượng thùng rác để xóa một lượt hoặc Clear history để xóa danh sách.

Lịch sử và ID ảnh yêu thích lưu trong localStorage của địa chỉ đang mở. Truy vấn hiện tại lưu trong sessionStorage của tab. Dùng cùng trình duyệt và cùng địa chỉ khi kiểm tra. Chuyển giữa `localhost` và `127.0.0.1` tạo hai vùng lưu riêng.

## 6. Kiểm thử giao diện và hiệu năng

Mở hai server như mục 2 và cài Microsoft Edge trên máy. Trong PowerShell thứ ba, chạy từ thư mục gốc.

```powershell
npm.cmd --prefix frontend run build
npm.cmd --prefix frontend run test:e2e
```

[Bộ test](frontend/e2e/luma.test.cjs) dùng Node Test Runner và Playwright Core. Mỗi test tạo một phiên trình duyệt riêng. Có thể đặt `$env:LUMA_BROWSER = 'chrome'` nếu dùng Google Chrome đã cài sẵn. Dùng dữ liệu COCO đầy đủ để chạy cả hai luồng.

| Mốc | Thao tác và tiêu chí đạt |
| --- | --- |
| FE08–FE11 | Chọn Find Similar, thêm ảnh thứ hai, nhập `on the beach` và kéo thanh Image/Text. Kiểm tra hai đầu 0% và 100% lần lượt theo trọng số ảnh. Bỏ ảnh và thử lại chỉ với chữ. |
| FE12–FE14 | Tìm `a blue car`, giảm ưu tiên `train`, Like và Dislike các ảnh khác nhau rồi nhấn Refine. Kiểm tra hai nhóm ID không giao nhau, tải thêm giữ điều kiện và truy vấn mới xóa đánh giá cũ. |
| FE15–FE17 | Lưu ảnh, tải lại trang rồi mở Favorites và History. Thử Undo, Redo và Reset sau khi tinh chỉnh. Reset chỉ xóa đánh giá. Thử xóa lịch sử và bỏ lưu ảnh. |
| FE18–FE19 | Thử ở 390 px và 1440 px bằng bàn phím và thao tác chạm. Kiểm tra focus, nhãn nút, độ tương phản và chế độ giảm chuyển động. |
| FE20–FE21 | Chạy test tự động, gồm trường hợp API trả 503, thử lại và tải lại trang. Kiểm tra số request trùng và xác nhận ảnh gốc chỉ tải khi mở preview. |
| FE22 | Cài từ bản mới theo mục 1. Kiểm tra cả hai server và chạy lại hai luồng trên. |

### Số đo trên máy phát triển

Trên Edge headless ở chiều rộng 1440 px, với Vite, FastAPI và CLIP trên CPU, gửi `a dog outdoors` 6 lần liên tiếp. Đo từ sự kiện submit đến khung hình ngay sau khi thumbnail đầu tiên của lưới mới có chiều rộng tự nhiên lớn hơn 0. Đây là ước lượng phía trình duyệt. Mỗi phiên bắt đầu từ Explore.

| Chỉ số | Trước FE21 | Sau FE21 |
| --- | ---: | ---: |
| Lần gửi đầu | 353 ms | 369 ms |
| Trung vị 5 lần lặp | 124 ms | 112 ms |
| Số POST /search | 6 | 1 |
| Ảnh gốc trước khi mở preview | 0 | 0 |

Giao diện ưu tiên thumbnail đầu tiên và lưu tối đa 12 trang kết quả hợp lệ trong bộ nhớ tab, mỗi trang 30 giây. Khóa gồm toàn bộ điều kiện tìm và phân trang. Để kiểm tra request mới sau khi đổi dữ liệu, tải lại trang. Mẫu đo nhỏ này cho thấy ít request hơn khi lặp lại cùng truy vấn. Thời gian cho truy vấn đầu tiên còn phụ thuộc tải máy.
