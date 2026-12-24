export interface CheckResult {
  ok: boolean
  message: string
}

function reason(error: unknown): string {
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'vaqt tugadi'
  return error instanceof Error ? error.message : String(error)
}

/** Verifies a Gemini key by asking for the configured model (cheap, read-only). */
export async function checkGeminiKey(apiKey: string, model: string): Promise<CheckResult> {
  try {
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}`, {
      headers: { 'x-goog-api-key': apiKey },
      signal: AbortSignal.timeout(15_000),
    })
    if (response.ok) {
      const json = (await response.json()) as { displayName?: string }
      return { ok: true, message: `Gemini ulandi · ${json.displayName ?? model}` }
    }
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      return { ok: false, message: 'Kalit qabul qilinmadi — AI Studio’dagi kalitni to‘liq nusxalab qo‘ying.' }
    }
    if (response.status === 404) {
      return { ok: false, message: `“${model}” modeli bu kalit uchun mavjud emas.` }
    }
    if (response.status === 429) {
      return { ok: false, message: 'Kalit to‘g‘ri, lekin bepul limit vaqtincha band. Birozdan so‘ng urinib ko‘ring.' }
    }
    return { ok: false, message: `Gemini ${response.status} qaytardi.` }
  } catch (error) {
    return { ok: false, message: `Gemini bilan aloqa yo‘q: ${reason(error)}` }
  }
}

/** Verifies a Hugging Face token via whoami. */
export async function checkHfToken(token: string): Promise<CheckResult> {
  try {
    const response = await fetch('https://huggingface.co/api/whoami-v2', {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
    })
    if (response.ok) {
      const json = (await response.json()) as { name?: string; auth?: { accessToken?: { role?: string } } }
      const role = json.auth?.accessToken?.role
      return { ok: true, message: `Hugging Face ulandi · ${json.name ?? 'akkaunt'}${role ? ` · ${role}` : ''}` }
    }
    if (response.status === 401) return { ok: false, message: 'Token noto‘g‘ri yoki bekor qilingan.' }
    return { ok: false, message: `Hugging Face ${response.status} qaytardi.` }
  } catch (error) {
    return { ok: false, message: `Hugging Face bilan aloqa yo‘q: ${reason(error)}` }
  }
}
