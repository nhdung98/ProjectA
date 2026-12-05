# Biên bản buổi demo ngày 04/12/2026

> [!IMPORTANT]
> **Trạng thái:** Bản khung đã điền sẵn thông tin kỹ thuật xác nhận từ repo; các phần đánh dấu `[Điền ...]` cần An hoặc người tham dự buổi demo bổ sung từ ghi chú thực tế trước khi chốt biên bản.

## 1. Thông tin chung

| Mục | Nội dung |
| --- | --- |
| **Dự án** | COS40005 – Computing Technology Project A (Phân loại 6 subtype sarcoma từ TCGA-SARC) |
| **Nội dung buổi họp** | Demo sản phẩm Sprint 2 (ứng dụng demo & kết quả Round B) cùng An |
| **Ngày / Giờ** | 04/12/2026, `[Điền giờ bắt đầu – giờ kết thúc]` |
| **Hình thức / Địa điểm** | `[Điền: Online (Zalo/Teams/Meet) hoặc trực tiếp]` |
| **Người tham dự** | Phạm Trương Quế An, `[Điền các thành viên khác tham dự, ví dụ: Trương Nam Hùng, Trần Minh Giang, Nguyễn Hoàng Dũng, ...]` |
| **Người ghi biên bản** | Trương Nam Hùng (phối hợp xác nhận cùng Phạm Trương Quế An) |

---

## 2. Nội dung đã demo

*(Tham chiếu kịch bản demo trên branch `giang/app-demo`, file `app/DEMO.md` — chỉnh sửa đúng theo những phần thực tế đã trình bày trong buổi 04/12):*

1. **Tổng quan bài toán & quy trình đánh giá (Protocol 3.0 Round B):**
   - Cohort 254 bệnh nhân TCGA-SARC, 20.531 đặc trưng gene, 6 subtype mất cân bằng (LMS 104 → MPNST 9).
   - Nested CV 5×3 outer, 4 inner folds, 14 biến thể từ bản đóng băng `p3.0-frozen` (`02f4927`).
   - Kết quả chính: **META-SELECT macro-F1 = 0,751 ± 0,007**; 1/11 cặp so sánh có kết luận (`P06 → P11` PAM kém hơn); pipeline chọn theo quy tắc ROPE ±0,01 là **P03**.
2. **Trình diễn ứng dụng Demo (`giang/app-demo`):**
   - Chế độ trình chiếu tương tác (`/tour`, 13 bước: từ biểu hiện gene, chọn 150 gene, bản đồ 254 bệnh nhân, lỗi MFS/UPS đến so sánh 14 cấu hình).
   - Trang **Predict** (`Open Predict` → `Load example`) với mô hình `P03` đã export và cảnh báo chỉ dùng cho nghiên cứu (không hiển thị xác suất chưa hiệu chỉnh).
3. **Nội dung bổ sung đã trình bày (nếu có):**
   - `[Điền thêm các màn hình, biểu đồ, hoặc nội dung khác đã demo trong buổi 04/12]`

---

## 3. Câu hỏi, góp ý và các vấn đề được nêu

*(Các vấn đề kỹ thuật đang mở từ cập nhật 04/12 đã được liệt kê sẵn để đối chiếu — cập nhật đúng phát biểu thực tế của An và nhóm):*

| STT | Chủ đề | Ý kiến / Câu hỏi được nêu | Ghi chú / Phản hồi tại buổi họp |
| --- | --- | --- | --- |
| 1 | **Dữ liệu demo & quyền riêng tư** | Hiện tại bản demo có chứa dữ liệu ở mức bệnh nhân (patient-level data) — cần xem xét chỉnh sửa trước khi công khai/demo rộng rãi. | `[Điền kết luận / hướng xử lý đã thống nhất]` |
| 2 | **Bundle mô hình P03 trên app** | `P03` đã được export kèm checksum model và model card trong manifest, nhưng chưa rõ người export và thời điểm; cần Giang xác nhận bundle đang chạy trên app. | `[Điền phản hồi của Giang / nhóm]` |
| 3 | **Trình bày kết quả & lưu ý khoa học** | Cách trình bày META-SELECT (`0,751`), tính nhạy theo ROPE (`P03` vs `P11`), và lỗi MFS↔UPS / MPNST sao cho trung thực, không khẳng định vượt trội khi chưa kết luận. | `[Điền góp ý cụ thể từ An]` |
| 4 | **Giao diện / trải nghiệm demo** | `[Điền góp ý về tốc độ, hiển thị, chữ trên màn chiếu, trang Predict, disclaimer banner, ...]` | `[Điền hướng chỉnh sửa]` |
| 5 | **Khác** | `[Điền thêm câu hỏi / góp ý khác nếu có]` | `[Điền phản hồi]` |

---

## 4. Các quyết định đã thống nhất

1. `[Điền quyết định 1 — ví dụ: Chốt giữ/sửa dữ liệu patient-level trên bản demo trước khi nộp]`
2. `[Điền quyết định 2 — ví dụ: Xác nhận bundle P03 đang dùng trên app hoặc export lại]`
3. `[Điền quyết định 3 — ví dụ: Thống nhất khung nội dung báo cáo Sprint 2 và buổi gặp supervisor]`

---

## 5. Đầu việc tiếp theo (Action Items)

| STT | Đầu việc | Người phụ trách | Hạn hoàn thành | Trạng thái |
| --- | --- | --- | --- | --- |
| 1 | Xác nhận bundle `P03` đang chạy trên app demo và quyết định có cần export lại không | Trần Minh Giang | `[Điền hạn]` | Đang chờ xác nhận |
| 2 | Rà soát và xử lý dữ liệu mức bệnh nhân (patient-level data) trên bản demo trước khi công khai | `[Điền người phụ trách: Giang / An / Dũng]` | 05/12/2026 | Đang xem lại |
| 3 | Hoàn thiện và đẩy lên GitHub kết quả A-36 (`decision_record.md`) và A-55 (`section_8_2.md`), cập nhật Jira | Trương Nam Hùng | 04/12/2026 | Đã xong cục bộ (`91dcb08`), chờ push & cập nhật Jira |
| 4 | Hoàn thiện slide tiến độ, báo cáo Sprint 2 và video demo | Toàn nhóm (điều phối slide/9.5a: Nam Hùng, Tiến Hưng) | 06/12/2026 | Đang thực hiện |
| 5 | `[Điền thêm đầu việc phát sinh từ buổi demo 04/12]` | `[Điền người phụ trách]` | `[Điền hạn]` | `[Điền trạng thái]` |

---

## 6. Xác nhận biên bản

- **Người soạn:** Trương Nam Hùng — Ngày: 04/12/2026
- **Người xác nhận (đồng thực hiện buổi demo):** Phạm Trương Quế An — Trạng thái: `[Chờ xác nhận]`
