# Kết quả Protocol 3.0 (vòng B)

Sinh tự động bởi `python -m src.p3 analyze`. Các ô **Nhận xét** để người phân tích viết.

## 0. Kiểm tra engine bằng P02

P02 mean macro-F1 = 0,7717; Round 1 = 0,7717. Dự đoán khác Round 1: 0/762. Điểm inner lệch tối đa 2.22e-16.

## 1. Bảng A · macro-F1 gộp 254 ca

| Pipeline | Vai trò | R1 | R2 | R3 | Mean ± SD |
| --- | --- | --- | --- | --- | --- |
| P01-MF DUMMY most_frequent | floor | 0,097 | 0,097 | 0,097 | 0,097 ± 0,000 |
| P01-ST DUMMY stratified | floor | 0,182 | 0,172 | 0,172 | 0,175 ± 0,005 |
| P02 R1-REF | Round 1 reference | 0,772 | 0,774 | 0,769 | 0,772 ± 0,003 |
| P03 SVM-BAL | ablation | 0,743 | 0,769 | 0,746 | 0,753 ± 0,014 |
| P04 SVM-BAL-K | ablation | 0,738 | 0,778 | 0,777 | 0,764 ± 0,023 |
| P05 SVM-BAL-MAD | ablation | 0,720 | 0,731 | 0,766 | 0,739 ± 0,024 |
| P06 LR-L2-BAL | candidate | 0,710 | 0,729 | 0,751 | 0,730 ± 0,020 |
| P07 LR-EN-BAL | main candidate | 0,703 | 0,756 | 0,747 | 0,735 ± 0,029 |
| P08 LR-L2-PRIOR | ablation | 0,729 | 0,706 | 0,733 | 0,723 ± 0,015 |
| P09 LR-L2-ANOVA | candidate | 0,776 | 0,773 | 0,763 | 0,771 ± 0,006 |
| P10 LR-L2-ANOVA-SMOTE | negative control | 0,728 | 0,758 | 0,784 | 0,757 ± 0,028 |
| P11 PAM | omics baseline | 0,623 | 0,686 | 0,645 | 0,651 ± 0,032 |
| P12 RF-BAL | nonlinear baseline | 0,685 | 0,728 | 0,702 | 0,705 ± 0,022 |
| P13 KNN | simple baseline | 0,732 | 0,723 | 0,733 | 0,729 ± 0,005 |

> **Nhận xét:** 

## 2. Bảng A2 · metric phụ (recall theo repeat 1, Wilson CI 95%)

| Pipeline | BA | MCC | Recall MFS | Recall MPNST |
| --- | --- | --- | --- | --- |
| P01-MF DUMMY most_frequent | 0,167 ± 0,000 | 0,000 ± 0,000 | 0/25 = 0,000 (0,000–0,133) | 0/9 = 0,000 (0,000–0,299) |
| P01-ST DUMMY stratified | 0,172 ± 0,005 | 0,059 ± 0,016 | 1/25 = 0,040 (0,007–0,195) | 0/9 = 0,000 (0,000–0,299) |
| P02 R1-REF | 0,767 ± 0,007 | 0,721 ± 0,015 | 13/25 = 0,520 (0,335–0,700) | 7/9 = 0,778 (0,453–0,937) |
| P03 SVM-BAL | 0,760 ± 0,011 | 0,685 ± 0,027 | 11/25 = 0,440 (0,267–0,629) | 7/9 = 0,778 (0,453–0,937) |
| P04 SVM-BAL-K | 0,767 ± 0,019 | 0,707 ± 0,021 | 12/25 = 0,480 (0,300–0,665) | 6/9 = 0,667 (0,354–0,879) |
| P05 SVM-BAL-MAD | 0,726 ± 0,035 | 0,694 ± 0,029 | 10/25 = 0,400 (0,234–0,593) | 5/9 = 0,556 (0,267–0,811) |
| P06 LR-L2-BAL | 0,752 ± 0,022 | 0,675 ± 0,029 | 10/25 = 0,400 (0,234–0,593) | 7/9 = 0,778 (0,453–0,937) |
| P07 LR-EN-BAL | 0,772 ± 0,031 | 0,685 ± 0,019 | 9/25 = 0,360 (0,202–0,555) | 7/9 = 0,778 (0,453–0,937) |
| P08 LR-L2-PRIOR | 0,738 ± 0,033 | 0,679 ± 0,019 | 11/25 = 0,440 (0,267–0,629) | 7/9 = 0,778 (0,453–0,937) |
| P09 LR-L2-ANOVA | 0,794 ± 0,002 | 0,726 ± 0,010 | 14/25 = 0,560 (0,371–0,733) | 7/9 = 0,778 (0,453–0,937) |
| P10 LR-L2-ANOVA-SMOTE | 0,776 ± 0,025 | 0,696 ± 0,022 | 14/25 = 0,560 (0,371–0,733) | 7/9 = 0,778 (0,453–0,937) |
| P11 PAM | 0,715 ± 0,036 | 0,597 ± 0,040 | 13/25 = 0,520 (0,335–0,700) | 7/9 = 0,778 (0,453–0,937) |
| P12 RF-BAL | 0,697 ± 0,018 | 0,664 ± 0,021 | 7/25 = 0,280 (0,143–0,476) | 4/9 = 0,444 (0,189–0,733) |
| P13 KNN | 0,736 ± 0,013 | 0,672 ± 0,015 | 12/25 = 0,480 (0,300–0,665) | 6/9 = 0,667 (0,354–0,879) |

> **Nhận xét:** 

## 3. Bảng B · macro-F1 theo từng outer fold

| Pipeline | R1·F1 | R1·F2 | R1·F3 | R1·F4 | R1·F5 | R2·F1 | R2·F2 | R2·F3 | R2·F4 | R2·F5 | R3·F1 | R3·F2 | R3·F3 | R3·F4 | R3·F5 | TB 15 fold |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P01-MF | 0,097 | 0,094 | 0,097 | 0,097 | 0,099 | 0,097 | 0,094 | 0,097 | 0,097 | 0,099 | 0,097 | 0,094 | 0,097 | 0,097 | 0,099 | 0,097 |
| P01-ST | 0,209 | 0,160 | 0,187 | 0,208 | 0,144 | 0,165 | 0,238 | 0,115 | 0,213 | 0,127 | 0,193 | 0,176 | 0,176 | 0,213 | 0,102 | 0,175 |
| P02 | 0,788 | 0,735 | 0,822 | 0,757 | 0,775 | 0,837 | 0,781 | 0,741 | 0,699 | 0,758 | 0,717 | 0,779 | 0,646 | 0,883 | 0,813 | 0,769 |
| P03 | 0,784 | 0,735 | 0,708 | 0,715 | 0,783 | 0,837 | 0,774 | 0,737 | 0,699 | 0,758 | 0,677 | 0,761 | 0,757 | 0,756 | 0,819 | 0,753 |
| P04 | 0,778 | 0,735 | 0,689 | 0,715 | 0,802 | 0,872 | 0,749 | 0,777 | 0,774 | 0,731 | 0,759 | 0,766 | 0,661 | 0,802 | 0,811 | 0,761 |
| P05 | 0,743 | 0,636 | 0,722 | 0,674 | 0,777 | 0,809 | 0,621 | 0,797 | 0,673 | 0,698 | 0,635 | 0,885 | 0,643 | 0,823 | 0,783 | 0,728 |
| P06 | 0,717 | 0,649 | 0,694 | 0,762 | 0,760 | 0,778 | 0,639 | 0,782 | 0,797 | 0,641 | 0,687 | 0,885 | 0,663 | 0,799 | 0,696 | 0,730 |
| P07 | 0,715 | 0,667 | 0,725 | 0,680 | 0,780 | 0,801 | 0,660 | 0,742 | 0,792 | 0,791 | 0,699 | 0,797 | 0,758 | 0,802 | 0,721 | 0,742 |
| P08 | 0,707 | 0,644 | 0,735 | 0,854 | 0,760 | 0,772 | 0,642 | 0,756 | 0,628 | 0,668 | 0,645 | 0,826 | 0,668 | 0,826 | 0,677 | 0,721 |
| P09 | 0,793 | 0,779 | 0,693 | 0,829 | 0,815 | 0,871 | 0,715 | 0,784 | 0,798 | 0,746 | 0,719 | 0,832 | 0,719 | 0,779 | 0,735 | 0,774 |
| P10 | 0,822 | 0,757 | 0,693 | 0,682 | 0,678 | 0,888 | 0,670 | 0,824 | 0,665 | 0,714 | 0,727 | 0,857 | 0,761 | 0,825 | 0,738 | 0,753 |
| P11 | 0,698 | 0,542 | 0,576 | 0,677 | 0,645 | 0,687 | 0,600 | 0,720 | 0,848 | 0,593 | 0,605 | 0,714 | 0,630 | 0,720 | 0,602 | 0,657 |
| P12 | 0,563 | 0,680 | 0,747 | 0,634 | 0,744 | 0,908 | 0,682 | 0,697 | 0,546 | 0,742 | 0,635 | 0,801 | 0,529 | 0,824 | 0,657 | 0,693 |
| P13 | 0,678 | 0,781 | 0,737 | 0,710 | 0,771 | 0,846 | 0,714 | 0,707 | 0,574 | 0,787 | 0,603 | 0,869 | 0,652 | 0,740 | 0,733 | 0,727 |

## 4. Bảng D · tham số được chọn ở mỗi outer fold

Mỗi ô ghi giá trị theo thứ tự tham số của grid: P02 C; P03 C; P04 k · C; P05 C; P06 C; P07 l1_ratio · C; P08 C · alpha; P09 k · C; P10 k · C; P11 shrink_threshold; P12 max_features · min_samples_leaf; P13 k · n_neighbors.

| Pipeline | R1·F1 | R1·F2 | R1·F3 | R1·F4 | R1·F5 | R2·F1 | R2·F2 | R2·F3 | R2·F4 | R2·F5 | R3·F1 | R3·F2 | R3·F3 | R3·F4 | R3·F5 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| P02 | 0.1 | 0.1 | 0.1 | 0.1 | 0.01 | 1 | 1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 | 0.1 |
| P03 | 0.01 | 1 | 0.01 | 0.1 | 0.1 | 1 | 0.1 | 0.01 | 1 | 0.1 | 0.01 | 0.1 | 0.01 | 0.01 | 0.01 |
| P04 | 500 · 0.1 | 150 · 1 | 100 · 0.01 | 150 · 0.1 | 2000 · 0.01 | 100 · 0.1 | 100 · 1 | 2000 · 0.01 | 100 · 0.1 | 2000 · 0.01 | 500 · 0.01 | 100 · 0.1 | 500 · 0.01 | 2000 · 0.01 | 100 · 0.01 |
| P05 | 0.01 | 0.001 | 0.001 | 0.01 | 0.01 | 0.01 | 0.01 | 0.001 | 0.001 | 0.01 | 0.01 | 0.01 | 0.001 | 0.01 | 0.001 |
| P06 | 10 | 0.001 | 0.0001 | 0.001 | 0.001 | 0.01 | 0.01 | 0.1 | 10 | 0.001 | 0.001 | 1 | 0.01 | 10 | 0.0001 |
| P07 | 0.5 · 0.1 | 0.1 · 1 | 0.1 · 0.01 | 0.5 · 0.1 | 0.9 · 1 | 0.1 · 0.1 | 0.9 · 1 | 0.1 · 0.01 | 0.5 · 0.1 | 0.5 · 1 | 0.5 · 0.1 | 0.1 · 0.01 | 0.5 · 0.1 | 0.5 · 0.1 | 0.9 · 0.1 |
| P08 | 0.001 · 0.5 | 0.001 · 0.5 | 10 · 1 | 0.1 · 0.5 | 0.1 · 1 | 1 · 0 | 0.01 · 0 | 0.01 · 0.5 | 0.1 · 0 | 0.01 · 0.5 | 1 · 1 | 0.1 · 1 | 1 · 1 | 0.1 · 0 | 0.01 · 1 |
| P09 | 2000 · 0.01 | 2000 · 0.01 | 1000 · 0.001 | 1000 · 0.01 | 2000 · 0.1 | 2000 · 1 | 500 · 1 | 1000 · 0.1 | 500 · 0.01 | 500 · 0.01 | 500 · 0.1 | 500 · 0.01 | 2000 · 1 | 500 · 0.01 | 500 · 0.01 |
| P10 | 500 · 0.01 | 250 · 0.01 | 250 · 0.001 | 250 · 0.01 | 500 · 0.001 | 2000 · 1 | 500 · 0.001 | 250 · 0.1 | 250 · 1 | 2000 · 0.01 | 500 · 1 | 500 · 0.1 | 250 · 0.01 | 250 · 0.1 | 1000 · 0.001 |
| P11 | None | None | None | None | None | None | None | 0.5 | None | None | 0.5 | None | None | None | None |
| P12 | sqrt · 3 | sqrt · 3 | sqrt · 3 | 0.01 · 3 | sqrt · 3 | sqrt · 3 | sqrt · 3 | 0.01 · 3 | 0.01 · 3 | sqrt · 3 | sqrt · 3 | sqrt · 1 | sqrt · 3 | sqrt · 3 | 0.01 · 3 |
| P13 | 100 · 1 | 500 · 3 | 500 · 5 | 100 · 3 | 100 · 5 | 100 · 1 | 100 · 3 | 500 · 5 | 100 · 1 | 500 · 5 | 500 · 5 | 500 · 3 | 500 · 3 | 100 · 3 | 500 · 5 |

Chạm biên grid ở ≥ 3/5 fold trong một repeat (chỉ báo cáo; grid đã đóng băng):

| Pipeline | Tham số | Repeat | Biên | Số fold | Ghi chú |
| --- | --- | --- | --- | --- | --- |
| P03 | model__C | R3 | 0.01 | 4/5 | extend once: add 0.001 |
| P04 | select__k | R2 | 100 | 3/5 | extend once: one step past 100; choose the value |
| P04 | model__C | R3 | 0.01 | 4/5 | extend once: add 0.001 |
| P08 | model__alpha | R2 | 0 | 3/5 | natural limit: nothing to extend |
| P08 | model__alpha | R3 | 1 | 4/5 | natural limit: nothing to extend |
| P09 | select__k | R2 | 500 | 3/5 | extend once: add 250 |
| P09 | select__k | R3 | 500 | 4/5 | extend once: add 250 |
| P10 | select__k | R1 | 250 | 3/5 | extend once: add 125 |
| P11 | model__shrink_threshold | R1 | None | 5/5 | natural limit: nothing to extend |
| P11 | model__shrink_threshold | R2 | None | 4/5 | natural limit: nothing to extend |
| P11 | model__shrink_threshold | R3 | None | 4/5 | natural limit: nothing to extend |
| P12 | model__max_features | R1 | sqrt | 4/5 | not applicable: only 2 grid values |
| P12 | model__max_features | R2 | sqrt | 3/5 | not applicable: only 2 grid values |
| P12 | model__max_features | R3 | sqrt | 4/5 | not applicable: only 2 grid values |
| P12 | model__min_samples_leaf | R1 | 3 | 5/5 | not applicable: only 2 grid values |
| P12 | model__min_samples_leaf | R2 | 3 | 5/5 | not applicable: only 2 grid values |
| P12 | model__min_samples_leaf | R3 | 3 | 4/5 | not applicable: only 2 grid values |
| P13 | select__k | R1 | 100 | 3/5 | not applicable: only 2 grid values |
| P13 | select__k | R2 | 100 | 3/5 | not applicable: only 2 grid values |
| P13 | select__k | R3 | 500 | 4/5 | not applicable: only 2 grid values |

## 5. Câu 1 · META-SELECT: con số chính

| Outer fold | Pipeline thắng (theo inner) | Tham số | Điểm inner | Điểm outer của nó |
| --- | --- | --- | --- | --- |
| R1·F1 | P10 LR-L2-ANOVA-SMOTE | {"model__C": 0.01, "select__k": 500} | 0,797 | 0,822 |
| R1·F2 | P10 LR-L2-ANOVA-SMOTE | {"model__C": 0.01, "select__k": 250} | 0,777 | 0,757 |
| R1·F3 | P09 LR-L2-ANOVA | {"model__C": 0.001, "select__k": 1000} | 0,747 | 0,693 |
| R1·F4 | P10 LR-L2-ANOVA-SMOTE | {"model__C": 0.01, "select__k": 250} | 0,781 | 0,682 |
| R1·F5 | P04 SVM-BAL-K | {"model__C": 0.01, "select__k": 2000} | 0,765 | 0,802 |
| R2·F1 | P09 LR-L2-ANOVA | {"model__C": 1, "select__k": 2000} | 0,783 | 0,871 |
| R2·F2 | P10 LR-L2-ANOVA-SMOTE | {"model__C": 0.001, "select__k": 500} | 0,828 | 0,670 |
| R2·F3 | P10 LR-L2-ANOVA-SMOTE | {"model__C": 0.1, "select__k": 250} | 0,767 | 0,824 |
| R2·F4 | P10 LR-L2-ANOVA-SMOTE | {"model__C": 1, "select__k": 250} | 0,772 | 0,665 |
| R2·F5 | P09 LR-L2-ANOVA | {"model__C": 0.01, "select__k": 500} | 0,789 | 0,746 |
| R3·F1 | P07 LR-EN-BAL | {"model__C": 0.1, "model__l1_ratio": 0.5} | 0,790 | 0,699 |
| R3·F2 | P04 SVM-BAL-K | {"model__C": 0.1, "select__k": 100} | 0,773 | 0,766 |
| R3·F3 | P07 LR-EN-BAL | {"model__C": 0.1, "model__l1_ratio": 0.5} | 0,776 | 0,758 |
| R3·F4 | P10 LR-L2-ANOVA-SMOTE | {"model__C": 0.1, "select__k": 250} | 0,799 | 0,825 |
| R3·F5 | P09 LR-L2-ANOVA | {"model__C": 0.01, "select__k": 500} | 0,760 | 0,735 |

**Tần suất thắng:** P10 7, P09 4, P04 2, P07 2.

**META-SELECT:** R1 0,748 · R2 0,759 · R3 0,746 → **0,751 ± 0,007**.

> **Nhận xét:** 

## 6. Câu 2 · Ablation (Bayesian correlated t-test)

### ROPE ± 0,01 (chính)

| Cặp | Thay đổi | Mean d | Kém hơn | Tương đương | Tốt hơn | Kết luận |
| --- | --- | --- | --- | --- | --- | --- |
| P02 → P03 | S4: + class weight | -0,015 | 0,57 | 0,22 | 0,21 | Chưa kết luận, nghiêng P03 kém hơn |
| P03 → P04 | S3: tune k 150-2000 | +0,008 | 0,24 | 0,29 | 0,47 | Chưa kết luận, nghiêng P04 tốt hơn |
| P04 → P05 | S3: drop ANOVA, use MAD 5000 | -0,033 | 0,73 | 0,14 | 0,13 | Chưa kết luận, nghiêng P05 kém hơn |
| P05 → P06 | S5: SVM -> LR L2 | +0,002 | 0,35 | 0,25 | 0,40 | Chưa kết luận, nghiêng P06 tốt hơn |
| P06 → P07 | S5: L2 -> elastic-net | +0,012 | 0,26 | 0,22 | 0,53 | Chưa kết luận, nghiêng P07 tốt hơn |
| P06 → P08 | S4: class weight -> threshold alpha | -0,009 | 0,49 | 0,23 | 0,28 | Chưa kết luận, nghiêng P08 kém hơn |
| P06 → P09 | S3: + ANOVA | +0,044 | 0,04 | 0,09 | 0,87 | Chưa kết luận, nghiêng P09 tốt hơn |
| P09 → P10 | S4: class weight -> SMOTE | -0,021 | 0,61 | 0,18 | 0,22 | Chưa kết luận, nghiêng P10 kém hơn |
| P06 → P11 | Other family: PAM | -0,073 | 0,98 | 0,02 | 0,01 | **P11 kém hơn** |
| P06 → P12 | Other family: RF | -0,037 | 0,68 | 0,11 | 0,22 | Chưa kết luận, nghiêng P12 kém hơn |
| P09 → P13 | Other family: kNN | -0,047 | 0,81 | 0,10 | 0,10 | Chưa kết luận, nghiêng P13 kém hơn |

### ROPE ± 0,02 (độ nhạy)

| Cặp | Thay đổi | Mean d | Kém hơn | Tương đương | Tốt hơn | Kết luận |
| --- | --- | --- | --- | --- | --- | --- |
| P02 → P03 | S4: + class weight | -0,015 | 0,44 | 0,42 | 0,14 | Chưa kết luận, nghiêng P03 kém hơn |
| P03 → P04 | S3: tune k 150-2000 | +0,008 | 0,14 | 0,54 | 0,32 | Chưa kết luận, nghiêng tương đương |
| P04 → P05 | S3: drop ANOVA, use MAD 5000 | -0,033 | 0,64 | 0,28 | 0,09 | Chưa kết luận, nghiêng P05 kém hơn |
| P05 → P06 | S5: SVM -> LR L2 | +0,002 | 0,24 | 0,48 | 0,28 | Chưa kết luận, nghiêng tương đương |
| P06 → P07 | S5: L2 -> elastic-net | +0,012 | 0,17 | 0,42 | 0,41 | Chưa kết luận, nghiêng tương đương |
| P06 → P08 | S4: class weight -> threshold alpha | -0,009 | 0,37 | 0,44 | 0,19 | Chưa kết luận, nghiêng tương đương |
| P06 → P09 | S3: + ANOVA | +0,044 | 0,02 | 0,19 | 0,79 | Chưa kết luận, nghiêng P09 tốt hơn |
| P09 → P10 | S4: class weight -> SMOTE | -0,021 | 0,51 | 0,34 | 0,15 | Chưa kết luận, nghiêng P10 kém hơn |
| P06 → P11 | Other family: PAM | -0,073 | 0,95 | 0,04 | 0,00 | **P11 kém hơn** |
| P06 → P12 | Other family: RF | -0,037 | 0,61 | 0,21 | 0,17 | Chưa kết luận, nghiêng P12 kém hơn |
| P09 → P13 | Other family: kNN | -0,047 | 0,74 | 0,20 | 0,07 | Chưa kết luận, nghiêng P13 kém hơn |

> **Nhận xét:** 

## 7. Câu 3 · Nhóm tương đương và pipeline mang sang app

### ROPE ± 0,01 (chính)

T = P02 R1-REF (0,772).

| X | Mean d (T − X) | P(T tốt hơn X quá ROPE) | Kết quả |
| --- | --- | --- | --- |
| P03 SVM-BAL | +0,015 | 0,567 | Trong nhóm |
| P04 SVM-BAL-K | +0,007 | 0,464 | Trong nhóm |
| P05 SVM-BAL-MAD | +0,041 | 0,790 | Trong nhóm |
| P06 LR-L2-BAL | +0,039 | 0,735 | Trong nhóm |
| P07 LR-EN-BAL | +0,027 | 0,660 | Trong nhóm |
| P08 LR-L2-PRIOR | +0,048 | 0,835 | Trong nhóm |
| P09 LR-L2-ANOVA | -0,005 | 0,351 | Trong nhóm |
| P10 LR-L2-ANOVA-SMOTE | +0,015 | 0,548 | Trong nhóm |
| P11 PAM | +0,111 | 0,956 | Loại |
| P12 RF-BAL | +0,076 | 0,932 | Trong nhóm |
| P13 KNN | +0,042 | 0,786 | Trong nhóm |

Nhóm tương đương: P02, P03, P04, P05, P06, P07, P08, P09, P10, P12, P13. Pipeline đơn giản nhất: **P03 SVM-BAL**.

### ROPE ± 0,02 (độ nhạy)

T = P02 R1-REF (0,772).

| X | Mean d (T − X) | P(T tốt hơn X quá ROPE) | Kết quả |
| --- | --- | --- | --- |
| P03 SVM-BAL | +0,015 | 0,440 | Trong nhóm |
| P04 SVM-BAL-K | +0,007 | 0,336 | Trong nhóm |
| P05 SVM-BAL-MAD | +0,041 | 0,708 | Trong nhóm |
| P06 LR-L2-BAL | +0,039 | 0,659 | Trong nhóm |
| P07 LR-EN-BAL | +0,027 | 0,566 | Trong nhóm |
| P08 LR-L2-PRIOR | +0,048 | 0,765 | Trong nhóm |
| P09 LR-L2-ANOVA | -0,005 | 0,264 | Trong nhóm |
| P10 LR-L2-ANOVA-SMOTE | +0,015 | 0,458 | Trong nhóm |
| P11 PAM | +0,111 | 0,939 | Trong nhóm |
| P12 RF-BAL | +0,076 | 0,899 | Trong nhóm |
| P13 KNN | +0,042 | 0,708 | Trong nhóm |

Nhóm tương đương: P02, P03, P04, P05, P06, P07, P08, P09, P10, P11, P12, P13. Pipeline đơn giản nhất: **P11 PAM**.

Hiệu năng của pipeline được chọn phải trích bằng con số META-SELECT (0,751 ± 0,007), không bằng điểm riêng của nó.

> **Nhận xét:** 

## 8. Confusion matrix của P03 SVM-BAL (repeat 1)

| Thật \ Dự đoán | LMS | DDLPS | UPS | MFS | SS | MPNST | Tổng |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **LMS** | 81 | 3 | 16 | 3 | 0 | 1 | 104 |
| **DDLPS** | 4 | 46 | 2 | 4 | 0 | 1 | 57 |
| **UPS** | 3 | 3 | 34 | 9 | 0 | 0 | 49 |
| **MFS** | 1 | 2 | 11 | 11 | 0 | 0 | 25 |
| **SS** | 0 | 0 | 0 | 0 | 10 | 0 | 10 |
| **MPNST** | 0 | 1 | 0 | 1 | 0 | 7 | 9 |

| Lớp | Số ca | Precision | Recall | F1 | Recall 95% Wilson CI |
| --- | --- | --- | --- | --- | --- |
| LMS | 104 | 0,910 | 0,779 | 0,839 | 0,690–0,848 |
| DDLPS | 57 | 0,836 | 0,807 | 0,821 | 0,687–0,889 |
| UPS | 49 | 0,540 | 0,694 | 0,607 | 0,555–0,805 |
| MFS | 25 | 0,393 | 0,440 | 0,415 | 0,267–0,629 |
| SS | 10 | 1,000 | 1,000 | 1,000 | 0,722–1,000 |
| MPNST | 9 | 0,778 | 0,778 | 0,778 | 0,453–0,937 |

Macro-F1 0,743, BA 0,750, MCC 0,660.

> **Nhận xét:** 

## 9. Độ nhạy

Chạy sau bước này cho P03 và P02, P06: `python -m src.p3 sensitivity --analysis S-5CLASS --pipeline P03 --pipeline P02 --pipeline P06` (tương tự cho S-TSS, S-206).

## 10. Runtime và số fit

| Pipeline | Member | Fit | Giây/fit | Phút (thời gian fit) | Warning |
| --- | --- | --- | --- | --- | --- |
| P01-MF | 1 | 75 | 0,14 | 0,2 | 0 |
| P01-ST | 1 | 75 | 0,14 | 0,2 | 0 |
| P02 | 1 | 315 | 0,47 | 2,4 | 0 |
| P03 | 1 | 315 | 0,44 | 2,3 | 0 |
| P04 | 1 | 1515 | 0,44 | 11,2 | 0 |
| P05 | 1 | 375 | 0,54 | 3,4 | 0 |
| P06 | 2 | 375 | 0,66 | 4,1 | 0 |
| P07 | 2 | 555 | 101,06 | 934,8 | 0 |
| P08 | 2 | 915 | 0,80 | 12,3 | 0 |
| P09 | 3 | 1215 | 1,10 | 22,2 | 0 |
| P10 | 3 | 1215 | 1,05 | 21,3 | 0 |
| P11 | 4 | 315 | 0,21 | 1,1 | 0 |
| P12 | 4 | 255 | 2,05 | 8,7 | 0 |
| P13 | 4 | 495 | 0,19 | 1,6 | 0 |

Máy của từng member:

- Member 1: Windows AMD64, 8 lõi
- Member 2: Windows AMD64, 12 lõi
- Member 3: Windows AMD64, 12 lõi
- Member 4: Windows AMD64, 16 lõi
