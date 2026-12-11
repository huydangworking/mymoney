# MyMoney (PWA)

Ứng dụng quản lý tiền cá nhân chạy trên trình duyệt điện thoại, cài được như app. Không cần máy chủ, không tải thư viện ngoài.

## Tính năng
- **Tổng quan**: tổng tiền các tài khoản, nợ còn lại, kỳ trả tiếp theo, cảnh báo thiếu tiền.
- **Lịch nợ**: xem Theo kỳ hoặc Theo khoản nợ (thu gọn/mở rộng). Mỗi khoản nợ có thể chia nhiều đợt (vd. 3 kỳ x 5.000.000 rồi 4 kỳ x 4.000.000), sửa số tiền/ngày từng kỳ (có thể áp dụng cho các kỳ sau), trả một phần, trả cả kỳ, hoàn tác.
- **Thu chi**: thu / chi / chuyển giữa tài khoản, có ngày, danh mục (Đầu tư, Sinh hoạt, Sức khỏe, Tiêu sản, Công việc, Đi chơi, Khác + tự thêm) và ô chi tiết; ghi chú tài chính theo ngày; xem theo Ngày / Tuần / Tháng / Năm.
- **Dự báo**: nhập hoặc chọn số tháng X để xem số tiền còn lại / phải trả sau X tháng, bảng dòng tiền từng tháng (nếu không có thu nhập mới), khoản gia hạn định kỳ, và cài đặt (xóa toàn bộ dữ liệu, có xác nhận 2 bước).

## Đưa lên GitHub Pages
1. Đẩy toàn bộ file trong thư mục này lên repo (file `index.html` nằm ở thư mục gốc của repo).
2. Repo → Settings → Pages → Source: **Deploy from a branch** → Branch `main`, thư mục `/ (root)` → Save.
   (Gói miễn phí cần repo **Public**.)
3. Sau ít phút mở `https://<tên-tài-khoản>.github.io/<tên-repo>/` bằng Chrome trên điện thoại → menu ⋮ → **Thêm vào màn hình chính**.

## Dữ liệu
- Lưu trong bộ nhớ trình duyệt (localStorage) trên chính điện thoại, không gửi đi đâu.
- Sẽ mất nếu xóa dữ liệu trang/gỡ app, hoặc đổi điện thoại. Không có sao lưu tự động.
- Khi sửa code và đẩy bản mới, nếu app chưa cập nhật: mở lại 1–2 lần (service worker `mymoney-v2` ưu tiên mạng), hoặc đổi tên cache trong `sw.js`.

## Kiểm thử
Có kịch bản Playwright mô phỏng người dùng (cảm ứng, nhiều cỡ màn hình, dữ liệu lớn); trang `?debug` mở `window.__app` cho việc đó.
