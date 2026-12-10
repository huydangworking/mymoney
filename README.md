# MyMoney (PWA)

Ứng dụng web quản lý tiền cá nhân: tài khoản, lịch trả nợ (PayLater, Mcredit...), thu chi, dự báo dòng tiền, gia hạn phần mềm. Cài lên màn hình chính như một app, chạy được khi không có mạng. Không cần build, không có máy chủ.

## Đưa lên GitHub Pages

1. Đẩy toàn bộ file trong thư mục này lên nhánh `main` của repo (file `index.html` nằm ở gốc repo).
2. Vào repo → **Settings → Pages** → mục **Build and deployment** chọn **Deploy from a branch**, nhánh `main`, thư mục `/ (root)` → **Save**.
3. Đợi 1-2 phút, app chạy tại `https://huydangworking.github.io/mymoney/`.

Lưu ý: tài khoản GitHub miễn phí chỉ bật được Pages cho repo **Public**. Điều này không làm lộ tiền của bạn vì dữ liệu nằm trong điện thoại, không nằm trong repo. Chỉ có mã nguồn và `seed.js` là công khai (xem bên dưới).

## Cài lên điện thoại Android

Mở đường link bằng **Chrome** → menu ⋮ → **Thêm vào màn hình chính** (hoặc **Cài đặt ứng dụng**). Từ đó mở bằng biểu tượng MyMoney như app thường.

## Lần đầu dùng

Ở tab **Tổng quan** bấm **Nạp dữ liệu từ bảng cũ** để có sẵn 5 tài khoản, 4 khoản nợ (14 kỳ như bảng), CapCut và tiền note, rồi chỉnh số dư cho khớp thực tế.

`seed.js` chứa số liệu mẫu đó. Sau khi đã nạp xong trên điện thoại, bạn có thể **xóa file `seed.js` khỏi repo** để số liệu không nằm công khai. App vẫn chạy bình thường (nút nạp sẽ tự biến mất).

## Dữ liệu nằm ở đâu

- Toàn bộ dữ liệu lưu trong trình duyệt trên điện thoại (localStorage), không gửi đi đâu.
- Xóa dữ liệu duyệt web của trang, gỡ app, hoặc đổi điện thoại sẽ **mất dữ liệu** vì app không có sao lưu.
- Mã PIN chỉ khóa màn hình app (băm PBKDF2, không lưu PIN gốc), không mã hóa dữ liệu. Quên PIN thì chỉ còn cách xóa dữ liệu trang.

## Cập nhật app

Sửa file rồi đẩy lên repo. App ưu tiên tải bản mới từ mạng, nên lần mở sau (có mạng) sẽ tự nhận bản mới; không ảnh hưởng dữ liệu.

## Tính năng

- **Tổng quan**: tổng tiền, nợ còn lại, tiền ròng, kỳ trả tiếp theo (đếm ngược ngày), ngày dự kiến hết nợ, cảnh báo thiếu tiền, danh sách tài khoản (có tùy chọn "không tính vào tổng"), tiền note.
- **Lịch nợ**: bảng giống bảng tính cũ. Thêm khoản nợ một lần, app tự sinh lịch hằng tháng. Tick "đã trả" thì chọn tài khoản để trừ tiền và ghi lịch sử; bỏ tick thì hoàn tiền lại.
- **Thu chi**: ghi thu / chi / chuyển giữa các tài khoản, xem theo tháng và danh mục.
- **Dự báo**: biểu đồ phải trả mỗi tháng, nợ còn lại theo thời gian, dòng tiền nếu không có thu nhập mới, mô phỏng tất toán sớm.
- **Khác**: gia hạn phần mềm (CapCut...), PIN, ẩn số dư.
