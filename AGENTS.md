<!-- BEGIN:nextjs-agent-rules -->
## Mandatory Testing Rule (Sau mỗi tính năng mới hoặc sửa lỗi)
Bất kỳ thay đổi nào thêm tính năng mới, thêm/sửa API, hoặc sửa bug đều CHƯA được coi là hoàn thành cho đến khi thực hiện đủ 3 bước sau:
1. **Viết hoặc cập nhật Unit Test** tương ứng với phần code vừa thay đổi:
   - **Backend (`apps/api`):** Bắt buộc có test trong `*.spec.ts` cho Service/Controller mới (cover ít nhất 1 happy path + 1 edge/error case, mock PrismaService).
   - **Frontend (`apps/web`):** Bắt buộc có test cho Service (kiểm tra endpoint/method/payload), Zustand Store, Hook hoặc Utility mới tạo/chỉnh sửa.
2. **Chạy toàn bộ bộ test tự động** (`npm test`) và xác nhận 100% test pass (không được bỏ qua hoặc comment test cũ bị fail).
3. **Chạy kiểm chứng build** (`npx tsc --noEmit` và `npm run build`) đạt 0 lỗi trước khi báo cáo kết quả cho người dùng.

<!-- END:nextjs-agent-rules -->
