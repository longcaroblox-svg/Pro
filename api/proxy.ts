export const config = { runtime: "edge" }

const UPSTREAM: Record<string, string> = {
  zen: "https://opencode.ai/zen/v1",
  go: "https://opencode.ai/zen/go/v1",
}

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, x-api-key, content-type",
  "access-control-allow-methods": "GET, POST, OPTIONS",
}

const rid = () => Math.random().toString(36).slice(2, 14)

export default async function handler(req: Request) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS })

  const url = new URL(req.url)
  const parts = url.pathname.split("/").filter(Boolean)

  // /zen/v1/... hoac /go/v1/... ; khong co prefix thi mac dinh zen
  const target = parts[0] === "go" ? "go" : "zen"
  if (parts[0] === "zen" || parts[0] === "go") parts.shift()
  const path = ("/" + parts.join("/")).replace(/^\/v1/, "")

  // Cong bao ve: chi ai co key cua BAN moi goi duoc
  const clientKey =
    req.headers.get("x-api-key") ||
    (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "")
  const allowed = (process.env.PROXY_KEYS || "").split(",").map((k) => k.trim()).filter(Boolean)

  if (allowed.length === 0) {
    return json({ error: "PROXY_KEYS chua duoc cau hinh tren Vercel" }, 500)
  }
  if (!clientKey || !allowed.includes(clientKey)) {
    return json({ error: "unauthorized" }, 401)
  }

  const upstreamKey = process.env.OPENCODE_API_KEY || "public"

  const res = await fetch(UPSTREAM[target] + path, {
    method: req.method,
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${upstreamKey}`,
      "user-agent":
        "opencode/1.15.0 ai-sdk/provider-utils/4.0.23 runtime/bun/1.3.13",
      "x-opencode-client": "cli",
      "x-opencode-project": "global",
      "x-opencode-request": `msg_${rid()}`,
      "x-opencode-session": `ses_${rid()}`,
    },
    body: req.method === "POST" ? await req.text() : undefined,
  })

  return new Response(res.body, {
    status: res.status,
    headers: {
      ...CORS,
      "content-type": res.headers.get("content-type") || "application/json",
      "cache-control": "no-cache",
    },
  })
}

function json(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "content-type": "application/json" },
  })
}
