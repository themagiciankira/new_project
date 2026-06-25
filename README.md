# Cờ 12 Con Giáp: Long Mạch Chiến

Web game online realtime lấy cảm hứng từ Jungle Chess, nhưng có bàn rộng 11×13, 12 quân theo 12 con giáp, địa hình mới và cơ chế Linh Khí.

## Chạy local

```bash
npm install
npm start
```

Mở:

```text
http://localhost:3000
```

## Deploy Render

- Build Command: `npm install`
- Start Command: `npm start`
- Health Check Path: `/health`
- Root Directory: để trống nếu `package.json` nằm ngoài cùng repo

## Luật chính

- Đỏ đi trước
- Mỗi bên có 12 quân: Tí, Mẹo, Dậu, Tị, Thân, Tuất, Mùi, Ngọ, Sửu, Dần, Hợi, Thìn
- Thìn là bậc 12, mạnh nhất
- Tí bậc 1 nhưng từ Sông có thể ăn Thìn
- Vào Đền đối phương hoặc ăn Thìn đối phương là thắng
- Đứng trên Long Mạch ở đầu lượt nhận +1 Linh Khí, tối đa 3
- 2 Linh Khí: Cố thủ, chọn quân mình +2 thủ
- 3 Linh Khí: Long Uy, Thìn làm tê liệt quân địch kề bên 1 lượt
