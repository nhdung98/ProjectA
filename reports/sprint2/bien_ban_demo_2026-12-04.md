# Biên bản buổi Capstone Showcase & Web Demo ngày 04/12/2026 (A-64)

## 1. Thông tin chung

| Mục | Nội dung |
| --- | --- |
| **Dự án** | COS40005 – Computing Technology Project A (Sarcoma Classifier — Phân loại 6 subtype sarcoma từ TCGA-SARC) |
| **Sự kiện** | COS40005 Capstone Showcase & trình diễn ứng dụng **Sarcoma Subtype Atlas** |
| **Ngày / Giờ** | Thứ Sáu, 04/12/2026 — 14:00 *(video web demo ghi lúc 15:34)* |
| **Hình thức / Địa điểm** | Trình bày trực tiếp tại lớp (màn hình TV & poster) kết hợp video demo web trực tuyến (`https://cos40005.realestzan.com`) |
| **Người tham dự** | Giảng viên: **Mr. Ananta Kar**; Đủ 7/7 thành viên Team 01: **5 trực tiếp** (Nguyễn Hoàng Dũng, Lê Đức Hoàng Vỹ, Nguyễn Thành Kiên, Bùi Tiến Hưng, Trương Nam Hùng) + **1 online** (Phạm Trương Quế An) + **Trần Minh Giang** trình bày phần Web Demo qua ghi hình |
| **Người ghi biên bản** | Trương Nam Hùng (tổng hợp từ bản ghi hình showcase và web demo ngày 04/12/2026) |
| **Bằng chứng ghi hình** | - Video trình bày Capstone Showcase (11:55): https://youtu.be/ecdbDm85bsg<br>- Video trình diễn Web Demo *Sarcoma Subtype Atlas* (04:41): https://www.youtube.com/watch?v=WNmXEaBUtPY |

---

## 2. Nội dung đã trình bày tại buổi Showcase (Video 11:55)

1. **Bài toán & thách thức dữ liệu (Lượt 1):**
   - Phân loại 6 subtype sarcoma mô mềm (`LMS` 104, `DDLPS` 57, `UPS` 49, `MFS` 25, `SS` 10, `MPNST` 9) từ dữ liệu biểu hiện gene TCGA-SARC.
   - Nêu rõ 2 thách thức chính: số chiều rất lớn (`20.531` gene trên `254` bệnh nhân → nguy cơ overfitting cao) và mất cân bằng lớp mạnh (`104` vs `9`).

2. **Pipeline triển khai & quy trình đánh giá Nested CV (Lượt 2):**
   - Giới thiệu pipeline triển khai cho bản demo (**P03**): biến đổi log → loại gene hằng số → chuẩn hoá (`StandardScaler`) → chọn 150 gene bằng ANOVA → Linear SVM có `class_weight="balanced"`.
   - Đánh giá tổng cộng 13 pipeline (14 biến thể) theo **nested cross-validation lặp 3 lần** (5 outer fold × 3 repeat, 4 inner fold cho tuning/scaling/chọn gene), chấm bằng **macro-F1** để các lớp hiếm có trọng số ngang lớp lớn.

3. **Kết quả thực nghiệm, quy tắc chọn mô hình & lỗi theo subtype (Lượt 2):**
   - Hai baseline Dummy đạt `0,10` và `0,18`; cả 12 pipeline học máy đều vượt xa baseline.
   - Pipeline đứng đầu (`P02`) đạt `0,7717`, `P09` sát phía sau, top 5 chênh dưới ~`0,02`. Theo quy tắc đã chốt trước, nhóm chọn pipeline đơn giản nhất trong nhóm không phân biệt được là **P03**.
   - Báo cáo con số trung thực không chệch của quy trình chọn (**META-SELECT = 0,7511**), không lấy `0,7717` làm điểm đại diện. Trong 11 cặp so sánh đăng ký trước, chỉ 1 cặp có kết luận rõ (`P11` kém hơn `P06`).
   - Phân tích lỗi theo subtype của `P03`: **SS** đạt `10/10` ở mọi lần lặp; **MFS** yếu nhất ở tất cả 12 pipeline (`0,59` recall), thường nhầm với **UPS**; **MPNST** chỉ có `9` ca nên 1 ca sai làm đổi recall ~`11` điểm phần trăm.

4. **Tiến độ kế hoạch vs thực tế Sprint 1 & Sprint 2 (Lượt 3):**
   - Kế hoạch ban đầu: Round A ở Sprint 1, Round B ở Sprint 2. Thực tế nhóm hoàn thành cả Round A và Round B trong Sprint 1, sau đó rà soát, gom gói kết quả, phân tích và chuẩn bị nền tảng cho Project B.

5. **Đạo đức nghiên cứu & làm việc nhóm (Lượt 4):**
   - Dữ liệu mở đã khử định danh từ cBioPortal (không chứa thông tin cá nhân/tài chính).
   - Báo cáo trung thực, tiếp nhận góp ý định kỳ từ client và supervisor; dùng macro-F1 để không bỏ quên lớp hiếm; khẳng định hệ thống chỉ phục vụ mục đích nghiên cứu, chưa được thẩm định lâm sàng.
   - Nêu cách phối hợp nhóm: nghiên cứu khởi đầu bởi nhóm trưởng, thiết kế protocol bởi An, tổ chức các buổi học chung, chia việc theo thế mạnh (thống kê vs thiết kế/chạy pipeline), và luân phiên thuyết trình với client.

6. **Bài học rút ra & định hướng Project B (Lượt 5):**
   - 4 bài học chính: (1) tái tạo một baseline từ bài báo công bố trước để làm mốc so sánh; (2) tham vấn chuyên gia sinh học/y khoa sớm hơn (đặc biệt về ranh giới MFS vs UPS); (3) kiểm chứng trên cohort độc lập bên ngoài; (4) tập trung diễn giải ý nghĩa sinh học/lâm sàng của mô hình thay vì chỉ nhìn độ chính xác.
   - Kế hoạch Project B: bổ sung baseline công bố, rà soát phân tách MFS vs UPS, và lập kế hoạch external validation.

---

## 3. Nội dung trình diễn Web Demo *Sarcoma Subtype Atlas* (Video 04:41 — Trần Minh Giang)

- **Triển khai thực tế trên cloud (không chạy local):** Ứng dụng chạy công khai qua HTTPS tại **`https://cos40005.realestzan.com`** (Cloudflare Workers/DNS + server Hetzner chạy backend suy luận Python, tự khởi động lại, không phụ thuộc máy cá nhân).
- **Cảnh báo & ghi nguồn rõ ràng:** Banner đầu trang ghi *"Research demonstration only. Not validated for clinical use. Trained on 254 TCGA-SARC patients"*; chân trang ghi nguồn *"Project A, Swinburne COS40005. Data: TCGA-SARC via cBioPortal"*.
- **Tính năng đã demo:**
  - `Overview`: bản đồ 3D PCA/t-SNE của 254 bệnh nhân theo 6 subtype, làm nổi bật vùng chồng lấn `MFS vs UPS`, hiển thị `META-SELECT macro-F1 = 0,7511 ± 0,0071` kèm giải thích vì sao không lấy `0,7717`.
  - `Predict`: tải file CSV / bấm `Load example` để chứng minh suy luận thật trên server (nhận diện mẫu thuộc tập train bằng fingerprint giá trị biểu hiện chứ không theo tên file; sửa giá trị gene làm đổi kết quả dự đoán theo thời gian thực, kiểm chứng qua Network inspector).
  - `Presentation`, `Results`, `Model card`, `Patient explorer`: dữ liệu gắn trực tiếp với ZIP kết quả Round B đã xác thực SHA-256 và tài liệu tự triển khai dưới 5 phút cho các thành viên.

---

## 4. Góp ý, câu hỏi & đầu việc sau buổi Showcase

- **Câu hỏi / góp ý trực tiếp tại buổi showcase:** Không có phiên hỏi đáp (Q&A) sau phần trình bày.
- **Đầu việc tiếp nối trước hạn nộp Sprint 2 (06/12/2026):**

| STT | Đầu việc | Người phụ trách | Hạn | Trạng thái |
| --- | --- | --- | --- | --- |
| 1 | Rà soát việc hiển thị dữ liệu mức bệnh nhân (patient-level data) trên bản demo công khai & xác nhận bundle `P03` | Trần Minh Giang, An, Dũng | 05/12/2026 | Đang rà soát |
| 2 | Hoàn tất kiểm tra độc lập A-36 (`decision_record.md` ký duyệt Kiên + reviewer) & merge nhánh `namhung/p3-roundAB-reports` | Trương Nam Hùng, Nguyễn Thành Kiên, Reviewer | 05/12/2026 | Đã cập nhật mục 6, chờ ký & merge |
| 3 | Cập nhật poster Canva theo bảng rà soát (P03, class weights, 12 ML + 2 baselines, 10/11 inconclusive, sửa lỗi chính tả) | Trương Nam Hùng | 05/12/2026 | Đã lưu trên Canva |
| 4 | Hoàn thiện báo cáo Sprint 2 (kiểm tra chéo mục/bảng, đóng góp chỉ tính trong Sprint 2) & nộp đúng hạn | Toàn nhóm | 06/12/2026 | Đang thực hiện |

---

## 5. Xác nhận biên bản

- **Người tổng hợp:** Trương Nam Hùng — Ngày: 05/12/2026
- **Nguồn đối chiếu:** Video Showcase (`ecdbDm85bsg`) và Video Web Demo (`WNmXEaBUtPY`) tải lên ngày 05/12/2026 (ghi hình ngày 04/12/2026).
