# AI Video Studio — shaxsiy AI video agent

G'oyani bitta matnda yozasiz — agent ssenariy, ovoz, kadr va subtitrni tayyorlab, 9:16 (1080×1920) MP4 video yig'adi. Studiya, pipeline va FFmpeg dvigateli bitta Next.js ilovasida.

> **Holat:** 1-bosqich (video dvigatel) va 2-bosqich (AI agent) tugallangan. To'liq arxitektura, texnologiyalar va xarajat hisobi: [`docs/ARXITEKTURA.md`](docs/ARXITEKTURA.md).

## Imkoniyatlar

- **Rejissyor (ssenariy):** Gemini `gemini-2.5-flash` qat'iy JSON sxema bilan (3–5 sahna: hikoya matni, kadr tavsifi, davomiylik, harakat, media turi). Gemini kaliti bo'lmasa kalitsiz Pollinations matn xizmati ishlatiladi.
- **Ovoz (TTS):** Microsoft Edge neyron ovozlari — o'zbek (`uz-UZ-MadinaNeural` / `SardorNeural`), rus va ingliz tillari; har sahna uchun mp3 va so'z vaqtlari. Sahna davomiyligi ovozga moslashadi: `LEAD + ovoz + TAIL + TRANSITION`.
- **Kadrlar:** Pollinations rasmlari kanvasga kesiladi. Video rejimida Hugging Face Spaces orqali Wan 2.2 (rasm→video) → LTX-Video (matn→video) zaxirasi → kvota yoki xato bo'lsa Ken Burns effekti. Dvigatel `scene.video` kliplarini ham render qiladi.
- **Subtitrlar:** ASS fayl orqali karaoke uslubi — ayni damda aytilayotgan so'z yoritiladi (Geist shriftlari bilan).
- **Video dvigateli:** FFmpeg grafigi — o'tishlar (xfade), rang gradatsiyasi, zoom/pan harakatlari, musiqa, `loudnorm`, platformalar uchun xavfsiz zona presetlari (TikTok, Reels, Shorts, Feed, YouTube), format variantlari `9:16`, `4:5`, `1:1`, `16:9` va sifat darajalari `draft`, `standard`, `high`.
- **Studio interfeysi:** g'oya formasi (til, ovoz, kadr rejimi: Video / Avto / Rasm + Ken Burns, musiqa), 5 qadamli ishlab chiqarish lentasi, jonli log, sahna kartochkalari, tayyor video Preview'da. Ish havolasi `?run=<id>` ko'rinishida saqlanadi — sahifa yangilansa ham tiklanadi.
- **Kalitlar xavfsizligi:** Gemini va Hugging Face kalitlari studiyadagi "Kalitlar" panelidan kiritiladi va faqat serverda (`.data/settings.json`, `0600`) yoki muhit o'zgaruvchilarida saqlanadi. Brauzerga faqat niqoblangan ko'rinish (`••••abcd`) qaytadi.

## Talablar

| Talab | Izoh |
|---|---|
| Node.js **20.9+** | Tavsiya: Node 22.18+ yoki 24 (`scripts/render-demo.ts` TypeScript faylini to'g'ridan-to'g'ri ishga tushiradi) |
| pnpm | Loyihada `packageManager: pnpm@12.3.4` ko'rsatilgan; corepack orqali avtomatik olinadi |
| FFmpeg / ffprobe | `libx264` va `libass` bilan (FFmpeg 7 da sinalgan). PATH'da bo'lishi kerak yoki `FFMPEG_PATH` / `FFPROBE_PATH` bilan ko'rsatiladi |
| Internet | Edge TTS, Pollinations va Hugging Face chaqiruvlari uchun |

FFmpeg o'rnatish:

```bash
# Ubuntu / Debian
sudo apt install ffmpeg
# macOS
brew install ffmpeg
# Windows
winget install Gyan.FFmpeg
```

## Tez boshlash

```bash
# 1) Loyiha papkasiga kiring
cd ai-video-studio

# 2) Ishga tushirish (bog'liqliklarni o'zi o'rnatadi)
./scripts/start.sh            # dev rejimi → http://localhost:3000
./scripts/start.sh --prod     # production: build + start
```

Windows'da: `scripts\start.bat` (yoki `scripts\start.bat --prod`).

Qo'lda ishga tushirish:

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local    # ixtiyoriy: kalitlarni shu yerga yozish mumkin
pnpm dev                      # http://localhost:3000
```

## Muhit o'zgaruvchilari

Barchasi ixtiyoriy — ilova kalitsiz ham ishlaydi (`.env.example` ga qarang):

| O'zgaruvchi | Standart | Vazifasi |
|---|---|---|
| `GEMINI_API_KEY` | — | Gemini bepul tier kaliti (ssenariy sifati yuqori bo'ladi) |
| `GEMINI_MODEL` | `gemini-2.5-flash` | Boshqa bepul Gemini modeli |
| `HF_TOKEN` | — | Hugging Face read tokeni — ZeroGPU navbatini kengaytiradi |
| `HF_SPACE_WAN` | `prithivMLmods/Wan2.2-Fast` | Rasm→video Space |
| `HF_SPACE_LTX` | `Lightricks/ltx-video-distilled` | Matn→video zaxira Space |
| `POLLINATIONS_MODEL` | anonim standart | Pollinations rasm modeli |
| `FFMPEG_PATH` / `FFPROBE_PATH` | `ffmpeg` / `ffprobe` | Binary yo'llari |

Kalitlarni studiyadagi **Kalitlar** panelidan ham kiritish mumkin — u yerdagi qiymat muhit o'zgaruvchisidan ustun turadi.

## Skriptlar

| Buyruq | Vazifasi |
|---|---|
| `pnpm dev` | Dev server (hot reload) |
| `pnpm build` / `pnpm start` | Production build va server |
| `pnpm typecheck` | TypeScript tekshiruvi (`tsc --noEmit`) |
| `node scripts/render-demo.ts [draft\|standard\|high] [9:16\|4:5\|1:1\|16:9]` | 1-bosqich dvigateli uchun smoke-test: ishlab turgan serverga demo render yuboradi (`BASE_URL`, standart `http://localhost:3000`) |
| `./scripts/start.sh [--prod]` | Bir buyruqli ishga tushirish (tekshiruv + `pnpm install` + server) |

## Qanday ishlaydi

1. **Ssenariy** — rejissyor g'oyani 3–5 sahnali tuzilmaga aylantiradi.
2. **Ovoz** — har sahna Edge TTS orqali mp3 bo'ladi, so'z vaqtlari olinadi.
3. **Kadr** — sahna uchun rasm (yoki video klip) yaratiladi, kanvasga moslanadi.
4. **Montaj** — sahna vaqtlari ovozga moslanadi, ASS subtitrlar va FFmpeg grafigi tuziladi.
5. **Render** — FFmpeg 1080×1920 H.264 + AAC MP4 chiqaradi; tayyor video Preview'da ochiladi.

### Asosiy API yo'llari

| Metod va yo'l | Vazifasi |
|---|---|
| `POST /api/agent/runs` | Agent ishini boshlash (g'oya, til, ovoz, rejim) |
| `GET /api/agent/runs/[id]` | Ish holati, qadamlar, loglar, tayyor video |
| `GET`/`PUT /api/agent/settings` | Kalitlar holati / kalitni saqlash yoki o'chirish |
| `POST /api/agent/settings/check` | Kalitni provayderda tekshirish |
| `POST /api/render` | Dvigatelga to'g'ridan-to'g'ri render yuborish (`{ spec, options }`) |
| `GET /api/render/[id]` | Render ishi holati va logi |
| `GET /api/render/[id]/[file]` | Tayyor fayl (mp4, poster) |
| `GET /api/assets/[...path]` | `.data/assets` ichidagi fayl |

## Loyiha tuzilishi

```
app/                 Next.js App Router: studio sahifasi va API route'lar
components/studio/   g'oya formasi, storyboard, preview, log, render boshqaruvi
components/agent/    agent paneli, kalitlar, qadamlar, sahna kartochkalari
lib/video/           FFmpeg dvigateli: spec, timeline, graph, ass, render, jobs, presets
lib/agent/           agent orkestratori: director, tts, media, compose, runs, settings
public/fonts/        subtitrlar uchun Geist shriftlari
public/demo/         demo render uchun namuna materiallar
scripts/             ishga tushirish skriptlari va demo smoke-test
docs/                arxitektura hujjati
.data/               (git'ga kirmaydi) renderlar, runlar, assetlar, kalitlar
```

Barcha ishlab chiqarilgan fayllar `.data/` ichida saqlanadi: `renders/`, `runs/`, `assets/`, `settings.json`. Tozalash uchun `.data/` papkasini o'chirish kifoya.

## Cheklovlar (halol ogohlantirish)

- **Pollinations anonim tarifi:** 1 rasm / 45 s — kutish taymer bilan ko'rsatiladi, 3 sahna ~3–4 daqiqa oladi.
- **Wan / LTX:** anonim ZeroGPU kvotasi tez tugaydi; oqim aniq xabar bilan Ken Burns zaxirasiga o'tadi. `HF_TOKEN` kvotani kengaytiradi.
- **Kalitsiz rejissyor:** o'zbek grammatikasida xatolarga moyil; `GEMINI_API_KEY` bilan sifat sezilarli yaxshilanadi.
- **Lokal ishlash modeli:** ishlar `.data/`da saqlanadi va Node jarayonida bajariladi; server qayta ishga tushsa faol ish uziladi. Uzoq muddatli navbat 3-bosqichda rejalashtirilgan.
- Edge TTS va tashqi AI xizmatlari uchun internet kerak.

## Yo'l xaritasi

- [x] **1-bosqich** — FFmpeg video dvigateli
- [x] **2-bosqich** — Agent: ssenariy, ovoz, rasm/video, subtitr
- [ ] **3-bosqich** — Web sayt: chat va tahrirlash interfeysi
- [ ] **4-bosqich** — Videolar tarixi va mening uslubim
- [ ] **5-bosqich** — Ijtimoiy tarmoqlarga tasdiq bilan joylash
