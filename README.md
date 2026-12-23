# MyMoney (PWA)

Ứng dụng quản lý tiền cá nhân chạy trên trình duyệt điện thoại, cài được như app. Không cần máy chủ, không tải thư viện ngoài.

## Tính năng
- **Tổng quan**: tổng tiền các tài khoản, nợ còn lại, kỳ trả tiếp theo, cảnh báo thiếu tiền và thẻ **Gia hạn phần mềm** (đã mua rồi / chưa mua, chu kỳ 1-3-6 tháng, 1 năm, tuỳ chọn hoặc một lần; nút Gia hạn có thể trừ tài khoản và ghi vào Thu chi).
- **Lịch nợ**: xem Theo kỳ hoặc Theo khoản nợ (thu gọn/mở rộng). Mỗi khoản nợ có thể chia nhiều đợt (vd. 3 kỳ x 5.000.000 rồi 4 kỳ x 4.000.000), sửa số tiền/ngày từng kỳ (có thể áp dụng cho các kỳ sau), trả một phần, trả cả kỳ, hoàn tác. **Điều chỉnh nhiều kỳ**: cộng thêm (mua thêm PayLater), giảm bớt (thanh toán trước, rút ngắn thời hạn), đặt lại số tiền, có xem trước.
- **Thu chi** (có ghi nhanh các khoản lặp lại, gợi ý chi tiết, nhân bản, chép giao dịch hôm qua, tìm kiếm không dấu, tóm tắt bằng lời, biểu đồ tròn, ngân sách theo danh mục): thu / chi / chuyển giữa tài khoản, có ngày, danh mục (Đầu tư, Sinh hoạt, Sức khỏe, Tiêu sản, Công việc, Đi chơi, Từ thiện, Khác + tự thêm) và ô chi tiết; ghi chú tài chính theo ngày; xem theo Ngày / Tuần / Tháng / Năm.
- **Từ thiện** (Tổng quan): đặt mục tiêu hàng tháng bằng % thu nhập (1/2/3/5/10% hoặc số lẻ như 2,5%) và/hoặc mức tối thiểu cố định. Tháng đã qua tính trên thu nhập đã ghi; tháng này và sau đó tính trên số lớn hơn giữa thu nhập đã ghi và thu nhập dự kiến (tab Dự báo); làm tròn lên nghìn đồng. Có thanh tiến độ tháng, biểu đồ 12 tháng (tháng đã góp / đạt mục tiêu), tổng năm, số tháng đã góp, chuỗi tháng liên tiếp, tổng từ trước đến nay, danh sách các lần góp, xem từng năm. Mỗi lần góp là một khoản chi danh mục Từ thiện (trừ tài khoản, sửa/xóa được; ghi từ hộp thoại thường cũng được tính). Có thể tính % trên **Thu nhập** hoặc trên **Số dư tài khoản** (chọn tài khoản nào được tính; tháng đã qua dùng số dư dựng lại từ giao dịch, tháng này lấy số cao hơn giữa đầu tháng và hiện tại nên việc góp không làm mục tiêu tụt). Chưa ghi thu nhập? Nhập "Thu nhập mỗi tháng để tính" (ước chừng) hoặc để app tự lấy thu nhập tháng gần nhất đã ghi; hộp thoại hiện luôn số tiền cho 1/2/3/5%. Tùy chọn tính khoản từ thiện dự kiến vào Dự báo (mặc định tắt).
- **Quản lý danh mục & gợi ý** (Dự báo → Cài đặt, hoặc chip "Quản lý" khi ghi giao dịch): danh mục tự thêm có thể đổi tên hoặc xóa (giao dịch cũ chuyển sang "Khác", có nút Hoàn tác); danh mục có sẵn có thể Ẩn/Hiện (trừ "Khác"), giao dịch cũ vẫn giữ nguyên; các gợi ý ghi nhanh có thể ẩn từng cái.
- **Mục nào thêm được thì xóa được**: lịch sử điều chỉnh nợ xóa từng dòng hoặc toàn bộ; kỳ nợ đã trả xóa được (hoàn tác các lần trả và hoàn tiền về tài khoản rồi mới xóa); ngân sách/ghi chú ngày xóa bằng cách để trống; mục tiêu từ thiện tắt được.
- **Dự báo**: nhập hoặc chọn số tháng X để xem số tiền còn lại / phải trả sau X tháng, bảng dòng tiền từng tháng (nếu không có thu nhập mới), các lần gia hạn phần mềm đến hạn, và cài đặt (xóa toàn bộ dữ liệu, có xác nhận 2 bước).

## Đưa lên GitHub Pages
1. Đẩy toàn bộ file trong thư mục này lên repo (file `index.html` nằm ở thư mục gốc của repo).
2. Repo → Settings → Pages → Source: **Deploy from a branch** → Branch `main`, thư mục `/ (root)` → Save.
   (Gói miễn phí cần repo **Public**.)
3. Sau ít phút mở `https://<tên-tài-khoản>.github.io/<tên-repo>/` bằng Chrome trên điện thoại → menu ⋮ → **Thêm vào màn hình chính**.

## Sao lưu
Tab Dự báo → Cài đặt: **Sao lưu (tải file)** và **Khôi phục từ file**. Nên sao lưu định kỳ và giữ file ở nơi an toàn (Google Drive, email cho chính mình).

## Dữ liệu
- Lưu trong bộ nhớ trình duyệt (localStorage) trên chính điện thoại, không gửi đi đâu.
- Sẽ mất nếu xóa dữ liệu trang/gỡ app, hoặc đổi điện thoại. Không có sao lưu tự động.
- Khi sửa code và đẩy bản mới, nếu app chưa cập nhật: mở lại 1–2 lần (service worker `mymoney-v5` ưu tiên mạng), hoặc đổi tên cache trong `sw.js`.

## Kiểm thử
Có kịch bản Playwright mô phỏng người dùng (cảm ứng, nhiều cỡ màn hình, dữ liệu lớn); trang `?debug` mở `window.__app` cho việc đó.

## Dùng trên máy tính (web)

- Mở đúng đường link GitHub Pages bằng Chrome/Edge/Firefox. Cửa sổ rộng từ 1000px trở lên sẽ có menu bên trái, nội dung rộng hơn, danh sách chia hai cột. Cửa sổ hẹp hơn tự về giao diện điện thoại.
- Phím tắt: `1`-`4` chuyển trang, `N` thêm giao dịch, `/` tìm giao dịch, `Esc` đóng hộp thoại. Phím tắt không chạy khi đang gõ chữ hoặc đang mở hộp thoại.
- Dữ liệu lưu riêng trong từng trình duyệt trên từng máy. Để chuyển từ điện thoại sang máy tính: trên điện thoại bấm "Sao lưu" (Dự báo), gửi file sang máy tính, rồi trên web bấm "Khôi phục".
- Mở app ở nhiều tab: tab nào lưu thì các tab còn lại tự nạp lại dữ liệu mới.
- Xóa dữ liệu duyệt web (cookies/site data) sẽ xóa luôn dữ liệu app, nên hãy sao lưu định kỳ.
