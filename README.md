# Mountain Project Scraper

Pequeño script en Node.js que abre la página pública de **Mountain Project** para el área de Argentina, lee la tabla de rutas clásicas y guarda nombre, ubicación (breadcrumb) y grado en un JSON.

## Herramientas

| Herramienta | Para qué |
|-------------|----------|
| **Node.js** | Entorno de ejecución (el proyecto usa **ES modules**: `"type": "module"` en `package.json`). |
| **Playwright** | Automatiza **Chromium** en modo **headless** (sin ventana): carga la página, espera elementos y lee el DOM como lo haría un navegador real. |
| **`fs/promises`** | Escribir el archivo de salida de forma asíncrona. |

No hace falta axios ni cheerio: el HTML que interesa depende del layout que pinta el sitio en el navegador; Playwright evita sorpresas con JavaScript o clases responsive.

## Cómo está armado el proyecto

```
mountain-project-scraper/
├── src/
│   ├── index.js      # Punto de entrada: llama a `scraper()`.
│   └── scraper.js    # Lógica: Playwright + extracción + escritura del JSON.
├── data/
│   └── output.json   # Salida generada (se crea/actualiza al ejecutar).
├── package.json
└── README.md
```

Flujo: `index.js` → `scraper()` → navega → selecciona filas → recorre cada fila → arma un array de objetos → escribe `data/output.json` y hace `console.log` del array.

## Cómo funciona (paso a paso)

1. **Lanzar Chromium** headless y abrir una pestaña nueva.
2. **Viewport** `1280×900`: conviene una vista “escritorio” porque el sitio muestra **dos tablas** de rutas según el ancho (ver más abajo).
3. **`page.goto`** a la URL del área (por defecto la de Argentina).
4. **`waitForSelector`** sobre filas de la tabla de escritorio. Playwright, por defecto, espera que el elemento exista **y sea visible**.
5. **`page.$$`**: obtiene todas las filas que coinciden con el selector.
6. Por cada `<tr>`:
   - **Nombre**: `td strong`.
   - **Ubicación**: `span.text-warm` o `span.text-warn` (breadcrumb con texto visible; en la web a veces aparece `…` en el medio).
   - **Grado**: `span.rateFrench` (convención que muestra Mountain Project en esa vista).
7. **`finally`**: siempre cierra el navegador y escribe el JSON (aunque falle el `try`, para no dejar procesos colgados y para que veas qué se llegó a recolectar).

La ruta de salida está resuelta con `import.meta.url` para que **siempre** sea `data/output.json` relativa al proyecto, **no** dependa de desde qué carpeta ejecutes `node`.

## Instalación y uso

```bash
npm install
```

La primera vez, Playwright puede pedirte instalar el binario del navegador:

```bash
npx playwright install chromium
```

Ejecutar:

```bash
node src/index.js
```

Salida: consola con el array y archivo **`data/output.json`** (indentado, UTF-8).

## Problemas que ya aparecieron (para no redescubrirlos)

### Timeout en `waitForSelector('tr.route-row')`

En el DOM hay **dos** tablas `.route-table`:

- **`hidden-sm-up`**: pensada para móvil; en viewport ancho suele estar con `display: none`.
- **`hidden-xs-down`**: pensada para escritorio; es la que ves en pantalla ancha.

El selector genérico `tr.route-row` matchea **ambas**. Playwright toma la **primera** coincidencia del DOM (la tabla móvil), que en escritorio **no es visible**, y el wait por visibilidad **nunca cumple** → timeout aunque “haya 30 elementos”.

**Solución aplicada:** acotar a la tabla de escritorio, por ejemplo:

`table.route-table.hidden-xs-down tr.route-row`

### `location` siempre `'N/A'`

En la tabla de escritorio el breadcrumb va en **`span.text-warm`**. Un selector con **`text-warn`** no coincide con esa celda.

**Solución aplicada:** `span.text-warm, span.text-warn` y leer el `innerText` del span completo (todo el camino de enlaces).

### `output.json` vacío pero el script “funciona”

Si antes el código escribía `results.json` con ruta relativa al **directorio actual de trabajo**, abrir `data/output.json` en el editor no mostraba nada porque **no era el mismo archivo**.

**Solución aplicada:** ruta fija a `data/output.json` desde `scraper.js`.

## Cómo extenderlo

- **Otro área o país:** cambia la URL en `page.goto(...)` (otro `area/ID/...` de Mountain Project).
- **Más columnas:** inspecciona la fila en DevTools y añade selectores similares (ojo con tablas duplicadas móvil/escritorio).
- **Depurar a ojo:** temporalmente `headless: false` en `chromium.launch` para ver el navegador.

## Nota sobre uso del sitio

Mountain Project es un servicio de terceros. Este repo es solo un ejemplo de aprendizaje/automatización sobre páginas públicas. Respeta sus [términos](https://www.mountainproject.com/) y no abuses del servidor (frecuencia razonable, sin redistribuir masivamente datos ajenos sin permiso).

---

*README pensado para el yo del futuro: si algo deja de funcionar, lo más probable es que cambió el HTML o las clases de Bootstrap en mountainproject.com; abrí DevTools en la tabla de escritorio y actualizá los selectores.*
