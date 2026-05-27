const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://35.154.0.7:8000"

export interface RunResponse {
  output: string
  error: string
  status: "success" | "error" | "timeout"
  execution_time?: number
}

export interface StreamChunk {
  type: "stdout" | "done"
  text?: string
  status?: "success" | "error" | "timeout"
  error?: string
}

export async function* runCodeStream(code: string, language = "python", stdin = ""): AsyncGenerator<StreamChunk> {
  const res = await fetch(`${API_BASE}/run/stream`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, language, stdin }),
  })

  if (!res.ok) {
    throw new Error(`Server error: ${res.status}`)
  }

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() || ""

    for (const line of lines) {
      if (line.startsWith("data: ")) {
        yield JSON.parse(line.slice(6)) as StreamChunk
      }
    }
  }
}

export async function runCode(code: string, language = "python", stdin = ""): Promise<RunResponse> {
  const res = await fetch(`${API_BASE}/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, language, stdin }),
  })

  if (!res.ok) {
    throw new Error(`Server error: ${res.status}`)
  }

  return res.json()
}

export async function startSession(code: string, language = "python"): Promise<string> {
  const res = await fetch(`${API_BASE}/run/start`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, language }),
  })
  if (!res.ok) {
    const detail = await res.json().catch(() => ({}))
    throw new Error(detail.detail || `Start session error: ${res.status}`)
  }
  const data = await res.json()
  return data.session_id
}

export async function* streamSession(sessionId: string): AsyncGenerator<StreamChunk> {
  const res = await fetch(`${API_BASE}/run/${sessionId}/stream`, { method: "GET" })
  if (!res.ok) throw new Error(`Stream error: ${res.status}`)

  const reader = res.body!.getReader()
  const decoder = new TextDecoder()
  let buffer = ""

  while (true) {
    const { done, value } = await reader.read()
    if (done) break

    buffer += decoder.decode(value, { stream: true })
    const lines = buffer.split("\n")
    buffer = lines.pop() || ""

    for (const line of lines) {
      if (line.startsWith("data: ")) {
        yield JSON.parse(line.slice(6)) as StreamChunk
      }
    }
  }
}

export async function sendStdin(sessionId: string, data: string): Promise<void> {
  const res = await fetch(`${API_BASE}/run/${sessionId}/stdin`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ data }),
  })
  if (!res.ok) throw new Error(`Stdin error: ${res.status}`)
}

export async function stopSession(sessionId: string): Promise<void> {
  await fetch(`${API_BASE}/run/${sessionId}/stop`, { method: "POST" })
}

export interface FormatResponse {
  formatted_code: string
  error?: string
}

export async function formatCode(code: string, language = "python"): Promise<FormatResponse> {
  const res = await fetch(`${API_BASE}/format`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ code, language }),
  })
  if (!res.ok) throw new Error(`Format error: ${res.status}`)
  return res.json()
}
