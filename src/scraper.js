import { chromium } from 'playwright';
import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputJsonPath = path.join(__dirname, '..', 'data', 'output.json');

const ROUTE_ROW_SELECTOR = 'table.route-table.hidden-xs-down tr.route-row';
const MAX_RETRIES = 3;
const NAV_TIMEOUT_MS = 60_000;

function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function withRetry(fn, retries = MAX_RETRIES) {
    for (let attempt = 1; attempt <= retries; attempt++) {
        try {
            return await fn();
        } catch (err) {
            if (attempt === retries) throw err;
            const delay = 2000 * attempt;
            console.warn(`Attempt ${attempt} failed: ${err.message}. Retrying in ${delay}ms...`);
            await sleep(delay);
        }
    }
}

async function scraper() {
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext({
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        viewport: { width: 1280, height: 900 },
    });
    const page = await context.newPage();

    // Block images, fonts, media and stylesheets to speed up loading
    await page.route('**/*', (route) => {
        if (['image', 'font', 'stylesheet', 'media'].includes(route.request().resourceType())) {
            route.abort();
        } else {
            route.continue();
        }
    });

    let results = [];

    try {
        await withRetry(async () => {
            await page.goto('https://www.mountainproject.com/area/106070288/argentina', {
                waitUntil: 'domcontentloaded',
                timeout: NAV_TIMEOUT_MS,
            });

            // Wait for the route rows to appear in the DOM
            await page.waitForSelector(ROUTE_ROW_SELECTOR, { timeout: 30_000 });

            // Wait for network to settle so any deferred dynamic content finishes loading.
            // networkidle can time out on pages with persistent connections — catch and continue.
            await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => {
                console.warn('networkidle timed out, continuing anyway.');
            });
        });

        // Extract all data in a single evaluate call to avoid stale element handle issues
        results = await page.$$eval(ROUTE_ROW_SELECTOR, (rows) =>
            rows.map((row) => {
                const nameEl = row.querySelector('td strong');
                // Desktop table uses text-warm for breadcrumb; text-warn appears in other contexts
                const locationEl = row.querySelector('span.text-warm, span.text-warn');
                const gradeEl = row.querySelector('span.rateFrench');
                return {
                    name: nameEl ? nameEl.innerText.trim() : 'N/A',
                    location: locationEl ? locationEl.innerText.trim() : 'N/A',
                    grade: gradeEl ? gradeEl.innerText.trim() : 'N/A',
                };
            })
        );

        console.log(`Found ${results.length} routes.`);
    } catch (error) {
        console.error('Scraping failed:', error.message);
    } finally {
        if (results.length > 0) {
            await fs.mkdir(path.dirname(outputJsonPath), { recursive: true });
            await fs.writeFile(outputJsonPath, JSON.stringify(results, null, 2), 'utf8');
            console.log(`Saved ${results.length} routes to ${outputJsonPath}`);
        } else {
            console.warn('No results to save — output file not updated.');
        }
        await browser.close();
    }
}

export { scraper };
