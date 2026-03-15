import { chromium, type BrowserContext, type Page, type Response } from "playwright";

/* ------------------------------------------------------------------ */
/*  TikTok Creative Center — Playwright scraper                        */
/*  Запускает headless Chromium, загружает страницу TCC, перехватывает  */
/*  API вызовы через page.route() и кликает "View More" для пагинации  */
/* ------------------------------------------------------------------ */

const TCC_HOST = "ads.tiktok.com";
const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const ITEMS_PER_PAGE = 20;
const TOTAL_PAGES = 5; // 20 × 5 = 100
const API_WAIT_TIMEOUT = 30_000;
const PAGE_TIMEOUT = 60_000;
const MAX_RETRIES = 3;
const VIEW_MORE_SELECTOR = "div.ViewMoreBtn_viewMoreBtn__fOkv2";

const MUSIC_PATH = "/business/creativecenter/inspiration/popular/music/pc/en";
const HASHTAG_PATH = "/business/creativecenter/inspiration/popular/hashtag/pc/en";

// Sounds: .../sound/rank_list, Hashtags: .../hashtag/list (разные эндпоинты!)
const ENDPOINTS = {
  sound: { route: "**/sound/rank_list*", match: "sound/rank_list", listKey: "sound_list" },
  hashtag: { route: "**/hashtag/list*", match: "hashtag/list", listKey: "list" },
} as const;

/* ---------- DNS resolve via Cloudflare DoH ----------------------- */

async function resolveIP(): Promise<string> {
  const res = await fetch(
    `https://cloudflare-dns.com/dns-query?name=${TCC_HOST}&type=A`,
    { headers: { Accept: "application/dns-json" }, signal: AbortSignal.timeout(10_000) },
  );
  const data = (await res.json()) as { Answer?: { type: number; data: string }[] };
  const record = data.Answer?.find((a) => a.type === 1);
  if (!record) throw new Error(`DNS: не удалось разрешить ${TCC_HOST}`);
  return record.data;
}

/* ---------- types ------------------------------------------------ */

export type RawSound = {
  title: string;
  author: string;
  clip_id: string;
  link: string;
  cover: string;
  rank: number;
  rank_diff: number | null;
  rank_diff_type: number;
  trend: { time: number; value: number }[];
  duration: number;
  country_code: string;
  promoted: boolean;
  [key: string]: unknown;
};

export type RawHashtag = {
  hashtag_name: string;
  hashtag_id: string;
  video_views: number;
  publish_cnt: number;
  rank: number;
  rank_diff: number | null;
  rank_diff_type: number;
  trend: { time: number; value: number }[];
  creators: { nick_name: string; avatar_url: string }[];
  is_promoted: boolean;
  [key: string]: unknown;
};

export type ScrapeResult = {
  sounds: RawSound[];
  hashtags: RawHashtag[];
  errors: string[];
};

/* ---------- core scraper ----------------------------------------- */

export async function scrapeTCC(
  country: string = "",
  period: number = 7,
): Promise<ScrapeResult> {
  const ip = await resolveIP();

  const browser = await chromium.launch({
    headless: true,
    args: [
      `--host-resolver-rules=MAP ${TCC_HOST} ${ip},MAP *.tiktok.com ${ip}`,
    ],
  });

  const result: ScrapeResult = { sounds: [], hashtags: [], errors: [] };

  try {
    // Sounds и hashtags парсим в отдельных контекстах
    result.sounds = await scrapeWithRetry(
      browser, "sound", MUSIC_PATH, country, period,
    ) as RawSound[];

    result.hashtags = await scrapeWithRetry(
      browser, "hashtag", HASHTAG_PATH, country, period,
    ) as RawHashtag[];
  } catch (e) {
    result.errors.push(e instanceof Error ? e.message : String(e));
  } finally {
    await browser.close();
  }

  return result;
}

/* ---------- retry wrapper ---------------------------------------- */

type APIItem = RawSound | RawHashtag;

async function scrapeWithRetry(
  browser: import("playwright").Browser,
  type: "sound" | "hashtag",
  pagePath: string,
  country: string,
  period: number,
): Promise<APIItem[]> {
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const items = await scrapeOnce(browser, type, pagePath, country, period);
    if (items.length > 0) return items;
    // TikTok CDN иногда не отдаёт данные — ждём и пробуем снова
    if (attempt < MAX_RETRIES) await new Promise((r) => setTimeout(r, 3000));
  }
  return [];
}

/* ---------- scrape one type in fresh context ---------------------- */

async function scrapeOnce(
  browser: import("playwright").Browser,
  type: "sound" | "hashtag",
  pagePath: string,
  country: string,
  period: number,
): Promise<APIItem[]> {
  const ep = ENDPOINTS[type];
  const items: APIItem[] = [];
  const ctx: BrowserContext = await browser.newContext({ userAgent: UA });

  try {
    const page: Page = await ctx.newPage();

    // Route interception BEFORE navigation — подменяем limit и фильтры
    await page.route(ep.route, async (route) => {
      const url = new URL(route.request().url());
      url.searchParams.set("limit", String(ITEMS_PER_PAGE));
      if (country) url.searchParams.set("country_code", country);
      url.searchParams.set("period", String(period));
      await route.continue({ url: url.toString() });
    });

    // Слушаем ответы API
    page.on("response", async (res: Response) => {
      if (!res.url().includes(ep.match)) return;
      try {
        const body = await res.json();
        if (body.code === 0 && body.data?.[ep.listKey]) {
          items.push(...body.data[ep.listKey]);
        }
      } catch { /* ignore */ }
    });

    // Загружаем страницу
    await page.goto(`https://${TCC_HOST}${pagePath}`, {
      waitUntil: "load",
      timeout: PAGE_TIMEOUT,
    });

    // Ждём первый API ответ
    for (let i = 0; i < API_WAIT_TIMEOUT / 1000 && items.length === 0; i++) {
      await page.waitForTimeout(1000);
    }

    if (items.length === 0) return [];

    // Кликаем "View More" для остальных страниц
    for (let p = 2; p <= TOTAL_PAGES; p++) {
      try {
        const btn = page.locator(VIEW_MORE_SELECTOR).first();
        await btn.waitFor({ timeout: 10_000 });
        const before = items.length;
        await btn.click();
        // Ждём новые данные
        for (let i = 0; i < 15 && items.length === before; i++) {
          await page.waitForTimeout(1000);
        }
        if (items.length === before) break; // нет новых данных — стоп
      } catch {
        break; // кнопка не найдена — больше страниц нет
      }
    }

    return items;
  } finally {
    await ctx.close();
  }
}
