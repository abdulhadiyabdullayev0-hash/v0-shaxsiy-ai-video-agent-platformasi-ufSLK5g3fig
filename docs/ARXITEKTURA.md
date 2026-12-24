# Shaxsiy AI Video Agent — Arxitektura, texnologiyalar va xarajat

**Maqsad:** chatga bitta g'oya yozasiz → agent ssenariy, rasm/video, ovoz va subtitr tayyorlaydi → FFmpeg 9:16 (1080×1920) video yig'adi → tahrirlaysiz, tasdiqlaysiz → ijtimoiy tarmoqlarga o'zi joylaydi.

---

## 1. Umumiy oqim

```
Siz (chat)
   │  "Kuniga 1 video: AI bilan kontent reja"
   ▼
┌─────────────────────────────────────────────────────────────┐
│  AGENT ORKESTRATORI  (Vercel Workflows — qadamlar saqlanadi)│
│                                                             │
│  1. Ssenariy      LLM → JSON: sahnаlar, matn, uslub         │
│  2. Ovoz          TTS → har sahnа audio + so'z vaqtlari     │
│  3. Vizual        rasm generatsiyasi (9:16) yoki AI klip    │
│  4. Subtitr       so'z vaqtlari → ASS fayl (karaoke)        │
│  5. Render        FFmpeg → 1080×1920 H.264 + AAC            │
│  6. Saqlash       video + poster + spec → Blob / R2         │
└──────────────────────────┬──────────────────────────────────┘
                           ▼
        Web ilova (Next.js): chat · preview · montaj tahriri
                           │
              "Joylash" tugmasi (sizning tasdig'ingiz)
                           ▼
        Nashr qadami: TikTok · Instagram Reels · YouTube Shorts
                      · Telegram · Facebook
```

Har bir qadam **idempotent va qayta uriniladigan** bo'ladi: render yiqilsa, ssenariy va ovoz qaytadan yaratilmaydi.

---

## 2. Texnologiyalar to'plami

| Qatlam | Tanlov | Nega shu |
|---|---|---|
| Frontend + backend | **Next.js 16** (App Router, React 19, Tailwind v4, shadcn/ui) | Chat, preview, API bitta joyda; Vercel'ga 1 bosishda deploy |
| Video dvigatel | **FFmpeg 7** (libx264, libass, zoompan, xfade, loudnorm) | Bepul, tez, to'liq nazorat; Python/Remotion'dan yengilroq |
| Orkestratsiya | **Vercel Workflows** | Uzoq ishlar (render, nashr) restart bo'lsa ham davom etadi |
| AI (2-bosqich, $0) | **Gemini** bepul tier (ssenariy) · **Edge TTS** (ovoz) · **Pollinations** (rasm) · **HF Spaces / @gradio/client** (Wan 2.2, LTX-Video) | Hammasi bepul/kalitsiz; zaxira zanjirlar bilan |
| Ma'lumotlar bazasi | **Neon Postgres + Drizzle ORM** | Loyihalar, renderlar, uslub, nashr tarixi |
| Autentifikatsiya | **Better Auth** (email + parol) | Shaxsiy hisob, sessiyalar |
| Fayl saqlash | **Vercel Blob** (boshlash uchun) → hajm oshsa **Cloudflare R2** | R2'da trafik bepul, video uchun arzon |
| Render ishchisi | 1–3 fazada: Vercel Function / Sandbox. 4+ fazada: alohida worker (Hetzner/Railway) | Og'ir CPU ishini web serverdan ajratish |
| Nashr | Meta Graph API (Reels), TikTok Content Posting API, YouTube Data API, Telegram Bot API | Rasmiy API'lar |

> **Ovoz (TTS) haqida izoh:** 2-bosqichda Microsoft Edge TTS tanlandi — `uz-UZ-MadinaNeural` / `uz-UZ-SardorNeural` o'zbek ovozlari bepul va so'z darajasidagi vaqtlarni ham beradi (karaoke subtitr uchun). Sifat yetmasa, 4-bosqichda pullik provayderlarga almashtirish oson: `lib/agent/tts.ts` bitta interfeys.

---

## 3. Video dvigatel (1-bosqich — shu yerda boshlanadi)

Dvigatel "retsept" (JSON `RenderSpec`) oladi va bitta MP4 chiqaradi. Retsept agent ham, web tahrirlovchi ham, siz ham bera olasiz — **bir xil format**.

```
RenderSpec
├─ aspect: 9:16 | 4:5 | 1:1 | 16:9        (kanvas o'lchami)
├─ platform: tiktok | reels | shorts | feed | youtube   (xavfsiz hudud)
├─ quality: draft | standard | high
├─ scenes[]: rasm, davomiylik, harakat (in/out/left/…), fit (cover|blur),
│            rang darajasi, o'tish turi (fade/slide/circleopen/…)
├─ captions[]: matn, start, end, stil (hook|caption|label),
│              so'z vaqtlari (karaoke uchun), urg'u so'zlar
├─ style: subtitr ko'rinishi, urg'u rangi, masshtab
├─ audio: { voice, music, musicVolume }
└─ watermark: @username
```

**Ichki quvur:**

```
rasm ─► 2× kanvasга scale/crop ─► zoompan (Ken Burns) ─► rang darajasi
      ─► xfade o'tishlar zanjiri ─► ASS subtitr (libass) ─► yuv420p
ovoz + musiqa ─► ducking (sidechain) ─► loudnorm -14 LUFS ─► AAC 48k
      ─► H.264 High / CRF 19 / faststart ─► MP4 + poster.jpg + subs.ass
```

**Nega shunday:**

- **Bitta FFmpeg jarayoni** — oraliq fayllar yo'q, tez va deterministik.
- **Subtitr ASS orqali** — so'zma-so'z karaoke urg'usi, shrink-wrap, xavfsiz hudud ichida avtomatik joylashuv. `drawtext`dan ancha kuchli.
- **9:16 asosiy, qolgan formatlar hosilasi** — bir xil retseptdan 4:5, 1:1, 16:9 variantlar (`fit: blur` bilan vertikal rasmni yo'qotmasdan).
- **Platforma xavfsiz hududlari** — TikTok'da pastki 500px va o'ng 140px UI ostida qoladi; subtitrlar shu chegaradan yuqorida turadi.
- **Har bir render — papkada**: `video.mp4`, `poster.jpg`, `subs.ass`, `spec.json`, `job.json`. 4-bosqichda bu papka bazaga ko'chadi.

**O'lchov:** 13 soniyalik 9:16 video 1080×1920, 30 fps — `medium` sifatda ~15–40 s (2 vCPU), `draft`da ~2 barobar tez.

---

## 4. Agent (2-bosqich) — barcha AI xizmatlari $0

Oqim: **G'oya → Ssenariy → Ovoz → Kadr → Montaj → Render**. Har qadam Web Studiyada jonli ko'rinadi (`/api/agent/runs/:id`, 600 ms polling).

| Qadam | Xizmat | Rejim | Kod |
|---|---|---|---|
| Ssenariy (Rejissyor) | **Google Gemini** `gemini-2.5-flash` (bepul tier, `responseSchema` bilan qat'iy JSON) | Kalit bo'lmasa — **Pollinations text** (kalitsiz, OpenAI-mos endpoint) | `lib/agent/director.ts` |
| Ovoz | **Microsoft Edge TTS** (`node-edge-tts`, kalitsiz): `uz-UZ-MadinaNeural` / `uz-UZ-SardorNeural`, `ru-RU-SvetlanaNeural` / `DmitryNeural`, `en-US-AvaNeural` / `AndrewNeural` | Har sahna → `.mp3` + `ffprobe` davomiyligi + so'z chegaralari (`.mp3.json`) | `lib/agent/tts.ts` |
| Kadr (rasm) | **Pollinations** (kalitsiz, anonim limit: 1 rasm / 45 s — `Retry after Ns` kutiladi) | Har doim ishlatiladi: klip uchun ham boshlang'ich kadr, Ken Burns uchun manba | `lib/agent/media.ts` |
| Kadr (video) | **Hugging Face Spaces** `@gradio/client` (kalitsiz yoki `HF_TOKEN` bilan): `prithivMLmods/Wan2.2-Fast` (rasm→video) → zaxira `Lightricks/ltx-video-distilled` (matn→video) | ZeroGPU kvotasi tugasa yoki `media: image` bo'lsa — Ken Burns | `lib/agent/media.ts` |
| Montaj | Ovoz yo'li (`adelay` + `amix`), so'z vaqtlaridan karaoke subtitrlar, `RenderSpec` yig'ish | 1-bosqich dvigateli tekshiradi (`parseRenderSpec`) | `lib/agent/compose.ts` |
| Render | 1-bosqich FFmpeg dvigateli (`jobs.ts`) | Klipli sahnalar `-stream_loop -1` + `trim`, rasmli sahnalar `zoompan` | `lib/video/graph.ts` |

**Vaqt audio haydovchisi:** `duration_i = LEAD(0.18) + voice_i + TAIL(0.42) + TRANSITION(0.45, i>0)`. Shunda `xfade` ustma-ust tushishini hisobga olganda ham nutq orasida doim 0.6 s pauza qoladi va subtitrlar aynan aytilayotgan so'zga tushadi.

Rejissyor qaytaradigan JSON (Gemini sxemasi / `DirectorDraft`):

```json
{
  "title": "…", "hook": "…", "visual_style": "cinematic photo, teal and amber grade",
  "scenes": [{
    "label": "Muammo", "narration": "…", "visual_prompt": "… (English, one concrete shot)",
    "duration": 5.2, "motion": "in | out | left | right | up | down | still", "media": "video | image"
  }]
}
```

Saqlash: `.data/runs/<runId>/run.json` (holat, qadamlar, lug'at), `.data/assets/<runId>/` (kadrlar, kliplar, ovozlar — `/api/assets/...` orqali beriladi).

---

## 5. Web ilova (3-bosqich)

- **Chat**: topshiriq → agent bosqichlari real vaqtda (SSE/Workflows stream).
- **Preview**: 9:16 pleyer + xavfsiz hudud ko'rsatkichi, platforma almashtirish.
- **Tahrir**: matnni tahrirlash (subtitr darhol qayta yoziladi), sahnаni almashtirish/almashtirish tartibi, ovoz va musiqa balansi, rang uslubi. Har tahrir — yangi render, eski versiya saqlanib qoladi.
- Tahrir faqat **retseptni** o'zgartiradi; render — alohida ish.

## 6. Tarix va "mening uslubim" (4-bosqich)

- `projects` → `videos` → `renders` (versiyalar), har biri bilan `spec`.
- `style_profiles`: tanish ohanglar, tez-tez ishlatiladigan hook shabletlari, subtitr rangi, shrift, musiqa turi, watermark, taqiqlangan mavzular. Profil agentga har doim qo'shiladi — siz ~10 marta tahrir qilsangiz, u o'zi shakllanadi.

## 7. Ijtimoiy tarmoqlarga joylash (5-bosqich)

- **Tasdig'siz hech narsa chiqmaydi**: video `ready` → siz "Joylash"ni bosasiz → `publish_jobs` yaratiladi.
- Har tarmoq uchun: bir marta OAuth, tokenlar shifrlangan holda saqlanadi.
- Telegram eng oson (Bot API). TikTok va Instagram uchun ilova ruxsatnomalari (app review) kerak — buni 5-bosqichdan oldin boshlash tavsiya etiladi, chunki tasdiq bir necha kun oladi.
- Har bir nashr natijasi (post URL, xato) tarixda qoladi; takroriy yuborishga qarshi idempotentlik kaliti.

---

## 8. Xavfsizlik

- API kalitlari faqat serverda: `GEMINI_API_KEY`, `HF_TOKEN` (env) yoki `.data/settings.json` (0600). Mijozga faqat `••••1234` ko'rinishidagi niqob qaytadi; studiya kaliti env'dan ustun turadi.
- Render faqat **o'z saqlash joyimizdagi** fayllarni o'qiydi (tashqi URL yo'q → SSRF yo'q).
- Tashqi so'rovlar qat'iy ro'yxat bilan cheklangan: Pollinations (`image.pollinations.ai`, `text.pollinations.ai`), Gemini, HF Spaces; HF javobidagi video faqat `*.hf.space` / `*.huggingface.co` / `*.gradio.*` hostlardan, 64 MB chegara va MP4 sarlavha tekshiruvi bilan olinadi.
- `/api/assets/...` segmentlarni regex bilan filtrlaydi va faqat `.data/assets` ildizidan o'qiydi (path traversal yo'q).
- FFmpeg'ga argumentlar massiv ko'rinishida beriladi (shell yo'q).
- Har bir render/nashr so'rovi sessiya egasiga tekshiriladi.
- Nashr faqat tasdiqdan keyin; OAuth tokenlari shifrlangan.
- FFmpeg'ga argumentlar massiv ko'rinishida beriladi (shell yo'q → buyruq kiritish xavfi yo'q).

---

## 9. Taxminiy oylik xarajat (AQSh dollari, 2026-yil oxiri)

### Doimiy

| Modda | Minimal | Standart | Faol |
|---|---|---|---|
| Vercel Pro | $20 | $20 | $20 |
| Neon Postgres | $0 (Free) | $0 (Free) | $19 (Launch) |
| Vercel Blob (saqlash + trafik) | $0–1 | $1–2 | $4–8 |
| Render ishchisi | $0 (Function/Sandbox) | $0–1 | $5–10 (Hetzner) |
| Domen (yillik $18 / 12) | $1.5 | $1.5 | $1.5 |
| **Jami doimiy** | **~$22** | **~$23** | **~$50** |

### Bitta video (30–45 s, 3–5 rasm, 1 ovoz) — 2-bosqich, bepul arxitektura

| Bosqich | Xizmat | Narx | Cheklov |
|---|---|---|---|
| Ssenariy (LLM) | Gemini `gemini-2.5-flash` bepul tier (yoki Pollinations) | $0 | daqiqada so'rov limiti |
| Ovoz (TTS) | Microsoft Edge TTS | $0 | kalitsiz |
| Rasmlar | Pollinations (anonim) | $0 | 1 rasm / 45 s har bir tarmoq uchun |
| Video kliplar | HF Spaces: Wan 2.2 → LTX-Video (ZeroGPU) | $0 | kalitsiz kvota kichik; `HF_TOKEN` bilan kengayadi |
| Render CPU | Lokal FFmpeg | $0 | — |
| **Bitta video** | | **$0** | |

> 1 va 2-bosqichlar to'liq bepul: hech qanday pullik API yo'q. Yagona "to'lov" — kutish vaqti (Pollinations navbati, ZeroGPU kvotasi).
> Pullik provayderlar (OpenAI, ElevenLabs, Runway) ataylab ulanmagan; 4-bosqichda (uslub/tarix) infra uchun Neon/Vercel qarori alohida ko'riladi.

---

## 10. Bosqichlar va qabul mezonlari

| # | Bosqich | Natija | Qabul mezoni |
|---|---|---|---|
| **1** | **Video dvigatel (FFmpeg)** | RenderSpec → MP4, subtitr, 4 format | 9:16 video tayyor; 4 format eksport; progress real vaqtda |
| **2** | **Agent (bepul)** | G'oya → Gemini/Pollinations ssenariy → Edge TTS → Pollinations/Wan/LTX kadrlar → RenderSpec → MP4 | Bitta g'oyadan to'liq video, $0, jarayon jonli ko'rinadi |
| 3 | Web: chat, preview, tahrir | Interaktiv tahrirlash | Matn/sahna o'zgartirilib qayta render |
| 4 | Tarix + uslub | Bazadagi loyihalar, versiyalar, profil | Eski videoni topib, qayta render qilish; uslub eslab qolinadi |
| 5 | Nashr (tasdiq bilan) | Telegram/TikTok/IG/YouTube | Tasdiqdan keyin joylanadi, tasdiqsiz — yo'q |

---

## 11. 2-bosqichni ishga tushirish

1. **Kalitlar (ixtiyoriy):**
   - `.env.example` dan nusxa oling: `cp .env.example .env.local` va `GEMINI_API_KEY` / `HF_TOKEN` ni to'ldiring, **yoki**
   - studiyadagi **"Kalitlar"** panelidan kalitni kiriting — u `.data/settings.json` (0600) da saqlanadi va env'dan ustun turadi. "Tekshirish" tugmasi kalitni Gemini/HF API'siga bitta yengil so'rov bilan tasdiqlaydi.
   - Kalitsiz ham hammasi ishlaydi: Rejissyor — Pollinations (sifati pastroq, 1 so'rov / 45 s), video kadrlar — HF ZeroGPU navbati (tez tugaydi), qolgani Ken Burns.
2. **Ishga tushirish:** `pnpm dev` → `http://localhost:3000`. G'oyani yozing, til / ovoz / kadr rejimini tanlang, "Agentni ishga tushirish".
3. **Kuzatish:** "Ishlab chiqarish lentasi" (Ssenariy → Ovoz → Kadr → Montaj → Render) har 600 ms da yangilanadi; ostida jonli log, kadrlar kartochkalari va tayyor video Preview'da ochiladi (retsept dvigatelga ham uzatiladi — formatni almashtirib qayta render qilish mumkin).
4. **Testlar (qo'lda):** `POST /api/agent/runs` → `{ idea, options }`; `GET /api/agent/runs/:id`; `GET /api/render/:jobId`. To'liq bepul oqim 3–5 sahna uchun ~2–4 daqiqa (Pollinations navbati), render 10 s video uchun ~20 s (draft).
