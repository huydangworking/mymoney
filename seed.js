/* Dữ liệu mẫu lấy từ bảng tính cũ. File này CHỈ dùng cho nút "Nạp dữ liệu từ bảng cũ".
 * Sau khi đã nạp xong trên điện thoại, bạn có thể xóa file này khỏi repo để số liệu không nằm công khai;
 * app vẫn chạy bình thường (dữ liệu đã nằm trong máy bạn). */
window.MYMONEY_SEED = {
  // [tên, số dư, tính vào tổng]
  accounts: [
    ['MB Bank', 0, true],
    ['MBS', 15564000, true],
    ['Techcombank', 0, true],
    ['Tiền mặt', 0, true],
    ['Tiền mặt (không tính)', 300000, false],
  ],
  start: [2026, 12, 5],   // kỳ đầu tiên: 5/12/2026, các kỳ sau cách nhau 1 tháng
  paidFirst: true,        // kỳ đầu đã tick "đã trả" trong bảng cũ
  debts: [
    ['TikTok PayLater', [406000, 335000, 335000, 335000, 335000, 335000, 335000, 335000, 102000, 102000, 102000, 0, 0, 0]],
    ['SPayLater', [2016000, 2000000, 2000000, 2000000, 1003000, 1003000, 1003000, 1003000, 1003000, 1003000, 894000, 198000, 30000, 0]],
    ['Mcredit', [1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000, 1485000]],
    ['Cake', [1342000, 1342000, 1342000, 1342000, 1342000, 1342000, 1342000, 1342000, 1342000, 1342000, 1342000, 1342000, 0, 0]],
  ],
  funds: [['Tiền note', 15600000]],
  // [tên, số tiền, [năm, tháng, ngày gia hạn tới], chu kỳ (tháng)]
  subs: [['CapCut', 622000, [2027, 12, 1], 12]],
};
