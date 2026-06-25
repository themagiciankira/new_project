# Hướng dẫn deploy Cờ 12 Con Giáp lên Render

1. Giải nén file zip.
2. Upload toàn bộ nội dung bên trong thư mục `zodiac-long-mach-online` lên GitHub.
3. Repo đúng phải có:

```text
public/
server.js
package.json
render.yaml
railway.json
README.md
```

4. Trên Render tạo Web Service mới, chọn repo GitHub.
5. Điền:

```text
Language: Node
Root Directory: để trống
Build Command: npm install
Start Command: npm start
Health Check Path: /health
Plan: Free
```

6. Bấm Create Web Service.

Sau khi deploy xong, mở link Render và gửi link phòng cho bạn bè.
