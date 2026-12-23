<!-- BEGIN:nextjs-agent-rules -->
<!-- END:nextjs-agent-rules -->

# Cobi Bread FE (`apps/web`) — Living Agent Standards

> Áp AI_Harness ngày 21/12/2026 (sau commit chuẩn UI `b6d5f9d`). Mọi phiên agent làm trong `apps/web` bắt buộc đọc file này + `PROGRESS.md` trước khi sửa code.

## 1. Quy tắc làm việc & Phạm vi
- **Một agent, một repo** tại một thời điểm; vòng việc lớn phải audit + trình kế hoạch trước khi sửa code.
- **Không tự ý** `commit`, `push`, `deploy`, sửa BE, chạy migration, cài package mới, hoặc xóa dữ liệu/file prompt. Không commit `*.md` prompt hay `.env*`.
- **Session memory:** đọc `PROGRESS.md` trước; tuyệt đối không sửa khu `LOCKED / COMPLETED` nếu chủ dự án chưa yêu cầu mở khóa.
- **Bộ nhớ dài hạn (`.agents/memory/` ở gốc workspace `Fe/`):**
  - Đầu session đọc `../../.agents/memory/INDEX.md` và `../../.agents/memory/STATE.md`.
  - Bị sửa lỗi phải ghi bài học vào `../../.agents/memory/LESSONS.md` ngay.
  - Chốt hoặc bác phương án phải ghi vào `../../.agents/memory/DECISIONS.md`.
  - Cuối session cập nhật `../../.agents/memory/STATE.md`.
- **Skill mặc định cho FE/UI:** đọc `ui-ux-pro-max` đầu tiên, sau đó `design-system`, `frontend-design`, `ui-styling`, `web-design-guidelines`, `vercel-react-best-practices`, `vercel-composition-patterns`, `test-driven-development`, `verification-before-completion`.
- **Báo cáo trung thực:** tách rõ đã viết / đã test / đã typecheck / đã lint / chưa bấm tay; không gộp chung thành "xong".

## 2. Cấu trúc thư mục & Quy ước đặt file (`apps/web/src/`)
- `app/`: `(auth)` (login/register/change-password), `(portal)/{admin,manager,staff}`, `(storefront)` (storefront + `/b2b/*`).
- `components/`:
  - `admin/`: màn hình Admin và các board dùng chung nhiều vai trò (`OrdersManagementBoard`, `InventoryFefoBoard`, `PaymentsManagementBoard`).
  - `manager/`, `staff/`: màn hình riêng từng vai trò.
  - `storefront/`: giao diện khách lẻ + cụm B2B (`B2bSubNav`, `B2bRfqForm`, `B2bCatalogView`, `B2bRequestsView`).
  - `account/`, `auth/`, `layout/` (`PortalShell`, `Header`, `Footer`, `AccountShell`).
  - `common/`: component nghiệp vụ dùng chung ≥ 2 khu vực (`StatusBadge`, `ActionButtons`, `FilterPills`, `RankBadge`, `GlobalLoadingOverlay`, `PortalDialog`, `PortalAlertDialog`, `PortalSheet`, `DataTable`, `PortalPageHeader`, `AdminListShell`, `TablePagination`, `EmptyState`, `Skeletons`, `RoleBadge`, `MediaUploader`).
  - `ui/`: primitive nguyên tử (Radix/Tailwind: `portal-dialog.tsx`, `alert-dialog.tsx`, `sheet.tsx`, `select.tsx`, `separator.tsx`, `dropdown-menu.tsx`, `Button.tsx`, `Card.tsx`, `Badge.tsx`).
- `services/` (`*Service.ts`), `stores/` (`*.store.ts`), `constants/` (`apiEndpoints.ts`, `status.ts`, `b2bRfq.ts`, `routes.ts`), `types/`, `hooks/` (`use*.ts`), `utils/`, `i18n/` (`vi.ts`, `en.ts`), `__tests__/` (đăng ký vào `scripts/run-tests.mjs`).
- **Cấm tạo component trùng chức năng** khi đã có component chuẩn trong `components/common` hoặc `components/ui`.

## 3. Ranh giới Storefront ↔ Portal
- **4 file legacy Storefront đang dùng:** `components/ui/dialog.tsx`, `components/common/PortalModal.tsx`, `components/common/ConfirmDialog.tsx`, `components/common/RoleBadge.tsx` → giữ nguyên contract & diện mạo mặc định cho Storefront.
- **Khu Portal** (`admin/`, `manager/`, `staff/`, `PortalShell`, `app/(portal)`) **cấm dùng** `PortalModal`, `ConfirmDialog`, `ui/dialog` cũ — bắt buộc dùng `PortalDialog`, `PortalAlertDialog`, `PortalSheet`.
- Không chạm Storefront (`Header`, `Footer`, `ProductCard`, `LocationBranchModal`, `AccountOrdersView`, `AddressBook`, landing `/b2b`) và không chạm logic thanh toán (`VietQrPaymentPanel`, VNPAY, Checkout) khi task thuộc Portal.
- Cấm import chéo `storefront → portal` và `portal → storefront` (ngoài 7 file nợ kỹ thuật cũ đã miễn trừ có kiểm soát trong `check:ui`).

## 4. Màu sắc & Bảng trạng thái
- Token thương hiệu khai báo tại `src/app/globals.css` (`--primary`, `--primary-hover`, `--foreground`, `--background`, `--espresso`, `--dark-warm`).
- **Cấm thêm mã màu hex mới (`#...`) trong khu Portal** (kể cả `#F37021`); dùng token CSS (`var(--primary)`) hoặc bảng màu Tailwind semantic. Chỉ miễn trừ mã màu SVG cho Recharts (`AdminDashboardCharts`, `ManagerDashboardCharts`, `DashboardChartPrimitives`). Cấm `bg-[#FAF8F5]` trong Portal.
- **Màu trạng thái duy nhất:** khai báo tập trung ở `src/constants/status.ts` (`ORDER_STATUS_STYLES`, `ORDER_STATUS_DOT_COLORS`, `ROLE_BADGE_STYLES`, `STORAGE_BADGE_STYLES`, `ACTIVE_STATUS_STYLES`, `BATCH_STATUS_STYLES`, `STOCK_REPORT_STATUS_STYLES`, `ORDER_SOURCE_BADGE_STYLES`) và `src/constants/b2bRfq.ts`, hiển thị qua `StatusBadge`.

## 5. Chuẩn UI Portal đã khóa (21/12/2026)
- **Dialog / Drawer:** `PortalDialog` cho form/thông tin; `PortalAlertDialog` cho xác nhận nguy hiểm/tiền (không đóng khi click ngoài, auto-focus nút Hủy); `PortalSheet` cho chi tiết slide-over.
- **Badge trạng thái (Kiểu A):** pill nền nhạt + chữ đậm cùng tông + viền nhạt qua `StatusBadge` (`CANCELLED` luôn màu đỏ).
- **Dropdown đổi trạng thái (Kiểu 1):** menu sạch **chấm màu + chữ + dấu tick**, dòng chọn `bg-orange-50 text-[#C2410C]`, không đặt pill màu rời bên trong `SelectItem`, nhãn đủ gọn không cắt chữ.
- **Thao tác bảng (Kiểu C):** ghost icon không viền/không nền ở trạng thái nghỉ qua `ActionButtons` / `IconActionButton` (`h-8 w-8`, có `title` + `aria-label`, thứ tự `xem → sửa → phụ/khóa → xóa`, xóa hover đỏ).
- **Bộ lọc (`FilterPills`):** `rounded-full`, chỉ chữ + số đếm, active cam nhạt `bg-orange-50 text-[#C2410C] border-orange-200` (không nền đen).
- **Typography & Scrollbar:** giữ `Be Vietnam Pro` + `Lora`, giảm một nấc đậm (`font-bold`/`font-semibold`, tránh `font-black`/`font-extrabold`); dùng thanh cuộn mảnh `.portal-thin-scroll` / `.admin-table-scroll`.
- **Xếp hạng (`RankBadge`):** #1 vương miện vàng (`Crown`), #2 huy chương bạc, #3 huy chương đồng, #4+ số nâu xám nhẹ — không dùng vòng tròn/ô vuông/pill đen.
- **Loading toàn màn hình (Mutation):** mọi thao tác ghi bắt buộc đi qua `useTrackGlobalLoading(isPending)` hoặc `withGlobalLoading(...)` để bật `GlobalLoadingOverlay` (khóa click/Escape, ref-counting không kẹt khi lỗi). Không bật cho GET, filter, phân trang, đổi tab.
- **Phạm vi chi nhánh Admin:** dùng `useAdminScopeStore` + bộ chọn trên sidebar `PortalShell`.
- **Trạng thái đủ 4 nhánh:** mỗi màn hình có đủ `loading / empty / error / forbidden` (`EmptyState`, `Skeletons`).

## 6. Cách thêm tính năng mới & Kiểm chứng bắt buộc
1. Tra `components/common` và `components/ui` trước khi tạo component mới.
2. Thêm trạng thái mới: khai báo trong `src/constants/status.ts` (hoặc `b2bRfq.ts`) trước rồi mới dùng qua `StatusBadge`.
3. Thêm thao tác ghi (mutation): bắt buộc gắn `useTrackGlobalLoading` (hoặc `withGlobalLoading`).
4. Cập nhật đủ song ngữ `src/i18n/vi.ts` + `src/i18n/en.ts`, viết/cập nhật unit test trong `src/__tests__/` và đăng ký ở `scripts/run-tests.mjs`.
5. Trước khi báo xong, chạy và đạt **0 lỗi** cả 4 lệnh trong `apps/web`:
   - `npm run check:ui`
   - `npx tsc --noEmit`
   - `npm test`
   - `npm run lint -- --quiet` (chạy thêm `npm run build` khi đổi route hoặc cấu hình Next.js).

## 7. Nợ kỹ thuật đã ghi nhận (dọn dần khi chạm file, không sửa lan)
- **Import `ProductCard` cũ trong 7 file Portal:** `AdminBranchesView`, `AdminDashboardView`, `AdminProductsView`, `InventoryFefoBoard`, `OrdersManagementBoard`, `ManagerDashboardView`, `ManagerReportsView` đang import `formatVND`/`getStorageBadge` từ `@/components/storefront/ProductCard` → khi chạm file nào thì chuyển sang `@/utils/format` và `@/components/common/StatusBadge`.
- **Hard-code hex cũ trong Portal (508 chỗ / 22 file):** đã khóa trần theo từng file trong `scripts/check-ui-standards.mjs` — cấm tăng thêm, giảm dần khi sửa file và hạ baseline tương ứng.
