# opencode-proxy-vercel

Proxy tối giản chạy trên **Vercel Edge**, biến OpenCode Zen / OpenCode Go thành một API
OpenAI-compatible mà bạn tự sở hữu và tự kiểm soát key.

```
App / script / Cursor / SDK OpenAI
        │  Authorization: Bearer <PROXY_KEYS cua ban>
        ▼
  your-app.vercel.app        ← proxy nay (Edge Function, stateless)
        │  Bearer <OPENCODE_API_KEY> + cac header x-opencode-*
        ▼
  opencode.ai/zen/v1   hoac   opencode.ai/zen/go/v1
```

---

## 1. Deploy

### Cách A — Vercel CLI

```bash
npm i -g vercel
cd opencode-proxy-vercel
vercel            # deploy preview
vercel --prod     # deploy production
```

### Cách B — GitHub

Push thư mục này lên một repo, vào vercel.com → **Add New → Project** → import repo.
Không cần build command, không cần framework preset (chọn **Other**).

---

## 2. Environment Variables

Vào Vercel → Project → **Settings → Environment Variables**, thêm:

| Biến | Bắt buộc | Ý nghĩa |
|------|----------|---------|
| `PROXY_KEYS` | Có | Key do **bạn** tự đặt để bảo vệ endpoint. Nhiều key phân cách bằng dấu phẩy. Ví dụ: `sk-haoxd-abc123,sk-team-xyz789` |
| `OPENCODE_API_KEY` | Không | API key OpenCode thật (Zen trả phí hoặc Go). Để trống = dùng free tier (`public`). |

> Không đặt `PROXY_KEYS` thì proxy trả 500 và từ chối phục vụ — đây là chủ ý,
> để bạn không vô tình public một endpoint không auth.

Sau khi thêm biến, **redeploy** lại một lần cho biến có hiệu lực.

---

## 3. Gọi thử

```bash
curl https://your-app.vercel.app/zen/v1/chat/completions \
  -H "Authorization: Bearer sk-haoxd-abc123" \
  -H "Content-Type: application/json" \
  -d '{
    "model": "deepseek-v4-flash-free",
    "messages": [{"role": "user", "content": "Xin chao"}],
    "stream": true
  }'
```

Liệt kê model:

```bash
curl https://your-app.vercel.app/zen/v1/models -H "x-api-key: sk-haoxd-abc123"
```

---

## 4. Routing

| Đường dẫn | Upstream |
|-----------|----------|
| `/zen/v1/*` (hoặc `/v1/*`) | `https://opencode.ai/zen/v1` — Zen, có model free |
| `/go/v1/*` | `https://opencode.ai/zen/go/v1` — OpenCode Go, cần subscription |

Mọi path phía sau `/v1` được forward nguyên vẹn: `/chat/completions`, `/models`, ...

---

## 5. Model free qua `/zen`

| Model ID | Ghi chú |
|----------|---------|
| `deepseek-v4-flash-free` | Ổn định nhất |
| `big-pickle` | Stealth model, ổn |
| `mimo-v2.5-free` | Xiaomi MiMo |
| `north-mini-code-free` | |
| `nemotron-3-ultra-free` | Hên xui |

Danh sách mới nhất: https://opencode.ai/docs/zen/#endpoints

---

## 6. Dùng với SDK / công cụ

### OpenAI SDK (Python)

```python
from openai import OpenAI

client = OpenAI(
    base_url="https://your-app.vercel.app/zen/v1",
    api_key="sk-haoxd-abc123",
)

r = client.chat.completions.create(
    model="deepseek-v4-flash-free",
    messages=[{"role": "user", "content": "Hello"}],
)
print(r.choices[0].message.content)
```

### OpenAI SDK (Node)

```js
import OpenAI from "openai"

const client = new OpenAI({
  baseURL: "https://your-app.vercel.app/zen/v1",
  apiKey: "sk-haoxd-abc123",
})
```

### Cursor / Continue / Cline

- Base URL: `https://your-app.vercel.app/zen/v1`
- API Key: giá trị trong `PROXY_KEYS`
- Model: `deepseek-v4-flash-free`

### opencode CLI

`~/.config/opencode/opencode.json`:

```json
{
  "provider": {
    "myproxy": {
      "name": "myproxy",
      "type": "openai",
      "apiKey": "sk-haoxd-abc123",
      "baseURL": "https://your-app.vercel.app/zen/v1",
      "models": {
        "myproxy/deepseek-v4-flash-free": {
          "id": "deepseek-v4-flash-free",
          "name": "myproxy/deepseek-v4-flash-free"
        }
      }
    }
  }
}
```

---

## 7. Vì sao cần các header `x-opencode-*`

Zen API từ chối request nếu thiếu chúng, kể cả khi đã có `Authorization: Bearer public`
(lỗi `AuthError`). Bộ header proxy tự chèn:

```
Authorization: Bearer public
User-Agent: opencode/1.15.0 ai-sdk/provider-utils/4.0.23 runtime/bun/1.3.13
x-opencode-client: cli
x-opencode-project: global
x-opencode-request: msg_<random>
x-opencode-session: ses_<random>
```

Nếu một ngày OpenCode đổi format và bạn nhận `AuthError`, chỗ cần sửa là object
`headers` trong `api/proxy.ts` — đặc biệt là chuỗi `User-Agent` (số version).

---

## 8. Giới hạn cần biết

**Timeout.** Edge Runtime của Vercel giới hạn thời gian response. Stream dài (agent chạy
vài phút) có thể bị cắt giữa chừng. Cách xử lý: bật **Fluid Compute** trong project
settings, hoặc đổi sang Node runtime — xoá dòng `export const config = { runtime: "edge" }`
và thêm vào `vercel.json`:

```json
{ "functions": { "api/proxy.ts": { "maxDuration": 300 } } }
```

(`maxDuration` > 60s cần gói Pro.)

**Rate limit theo IP.** Vercel dùng IP dùng chung. Free tier của Zen giới hạn theo IP nên
bạn có thể dính 429 vì người dùng Vercel khác, không phải vì bạn. Nếu gặp thường xuyên,
chạy proxy trên VPS riêng thay vì serverless.

**Không có `/v1/messages`.** Proxy này chỉ passthrough định dạng OpenAI. Claude Code /
Claude Desktop nói định dạng Anthropic nên chưa dùng được — cần thêm tầng dịch
Anthropic ↔ OpenAI (tool calls, SSE hai chiều, reasoning blocks).

**Không chạy được `opencode` CLI.** Serverless không có process thường trú. Các proxy kiểu
`opencode-llm-proxy` hay `cli-opencode-proxy` bắt buộc VPS/Docker, không port lên Vercel được.

---

## 9. Cấu trúc

```
opencode-proxy-vercel/
├── api/
│   └── proxy.ts        toàn bộ logic (~70 dòng)
├── vercel.json         rewrite mọi path về /api/proxy
├── package.json
├── tsconfig.json
├── .env.example
├── .gitignore
└── README.md
```

MIT.
