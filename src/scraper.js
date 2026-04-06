import {chromium} from 'playwright';
import fs from 'fs/promises';
import path from 'path';
import {fileURLToPath} from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outputJsonPath = path.join(__dirname, '..', 'data', 'output.json');

async function scraper(){
    //Abro una instancia de Chrome sin interfaz gráfica (headless) y creo una nueva página
    const browser = await chromium.launch({headless: true});
    const page = await browser.newPage();
    // Hay dos tablas `.route-table`: `hidden-sm-up` (solo móvil, primero en el DOM) y
    // `hidden-xs-down` (escritorio). Si no hago eso, Playwright toma filas de la
    // tabla móvil oculta en viewport ancho y waitForSelector(visible) hace timeout.
    await page.setViewportSize({width: 1280, height: 900});
    const routeRowSelector = 'table.route-table.hidden-xs-down tr.route-row';
    const results = [];
    
    try {
        await page.goto('https://www.mountainproject.com/area/106070288/argentina');
        await page.waitForSelector(routeRowSelector);
        const routeRows = await page.$$(routeRowSelector);
        console.log(`Found ${routeRows.length} routes on the page.`);
        //Recorro cada fila de cada ruta de escalada en argentina y extraigo sus datos.
        for(const route of routeRows){ 
            const routeName = await route.$('td strong');
            // Escritorio usa `text-warm` (breadcrumb completo en el span); `text-warn` aparece en otros contextos.
            const routeLocation = await route.$('span.text-warm, span.text-warn');
            const routeGrade = await route.$('span.rateFrench');
            results.push({
                name: routeName ? await routeName.innerText() : 'N/A',
                location: routeLocation ? (await routeLocation.innerText()).trim() : 'N/A',
                grade: routeGrade ? await routeGrade.innerText() : 'N/A'
            })
        } 
        
    } catch (error) {
        //Manejo de errores
        console.error('Error occurred while navigating to the page: ', error);
    
    } finally {
        //Muestro los resultados por consola
        console.log(results);
        await fs.mkdir(path.dirname(outputJsonPath), {recursive: true});
        await fs.writeFile(outputJsonPath, JSON.stringify(results, null, 2), 'utf8');
        //Cierre seguro del navegador
        await browser.close();
    }
}

export {scraper};