# ReadIt

Lector de libros electrónicos para Windows, inspirado en Apple Books y Foliate.
Construido con **Tauri 2 + React + TypeScript** y **[foliate-js](https://github.com/johnfactotum/foliate-js)** como motor de lectura.

- Biblioteca con portadas, «Seguir leyendo», orden y búsqueda. Los libros se copian a la carpeta de la app (`%APPDATA%\com.readit.desktop\library`) y se detectan duplicados por hash.
- Formatos: EPUB, MOBI, AZW3, FB2/FBZ y CBZ.
- Lector paginado (1 o 2 columnas) o con desplazamiento; temas Claro, Sepia, Gris, Oscuro, Negro o Auto; fuente, tamaño, interlineado, márgenes, justificado y guiones.
- Subrayados en 5 colores (o línea), notas, marcadores y exportación a Markdown.
- Búsqueda en el libro con resultados por capítulo; notas al pie en ventana emergente.
- Colecciones (arrastra libros a la barra lateral), estantes Leyendo / Quiero leer / Terminados.
- Catálogo para buscar y descargar libros gratuitos y legales: Project Gutenberg, Wikisource y cualquier catálogo OPDS que añadas (Calibre, Kavita, bibliotecas…). La red se hace en Rust (`src-tauri/src/net.rs`), sin abrir la CSP del WebView.
- Discord Rich Presence: muestra en tu perfil el libro que lees y tu progreso (o solo «Leyendo un libro»). Se puede desactivar en Ajustes. El Application ID está en `src-tauri/src/discord.rs`.
- Estadísticas: meta diaria, rachas, minutos por día y tiempo por libro.
- Interfaz en inglés (por defecto), español, alemán, francés, italiano y portugués. El idioma se cambia en **Ajustes**, junto con el tema, la meta diaria, Discord y las actualizaciones.
- «Abrir con ReadIt» para archivos .epub (asociación de archivos del instalador).

## Requisitos

- Node.js 20+ y npm
- Rust (toolchain `stable-msvc`) y Visual Studio Build Tools con «Desarrollo de escritorio con C++»
- WebView2 (incluido en Windows 11)

## Desarrollo

```sh
git submodule update --init   # descarga foliate-js en src/vendor/foliate-js
npm install
npm run tauri dev             # abre la app con recarga en caliente
```

Otras órdenes:

```sh
npm test                      # tests unitarios (Vitest)
npm run typecheck             # comprobación de tipos
cd src-tauri && cargo test    # tests de Rust
npm run tauri build           # instalador MSI y NSIS en src-tauri/target/release/bundle/
```

## Idiomas

Los textos de la interfaz están en `src/i18n/`: `en.ts` es la referencia (inglés, idioma por defecto) y cada
idioma tiene su archivo con las mismas claves (TypeScript avisa si falta alguna). Para añadir un idioma:

1. Copia `src/i18n/en.ts` como `src/i18n/xx.ts` (código ISO del idioma) y traduce los textos.
2. Regístralo en `LOCALES` y `MESSAGES` de `src/i18n/index.ts`.

Los errores de Rust se devuelven como códigos (`ERR:codigo` o `ERR:codigo:detalle`) y se traducen en la interfaz
con `errors` de cada idioma.

## Publicar una actualización

Las apps instaladas buscan versiones nuevas al abrirse (y cada 6 horas) en
[DRosadoS/readit-releases](https://github.com/DRosadoS/readit-releases), un repositorio público
que solo contiene los instaladores. Si hay una nueva, muestran un aviso para actualizar con un clic.

```powershell
npm run release -- 0.3.0 "Qué hay de nuevo en esta versión"
```

El script sube la versión, compila, firma, crea la release con `latest.json` y hace commit y
etiqueta en este repositorio. Necesita que no haya cambios sin guardar en git.

**Clave de firma:** `%USERPROFILE%\.tauri\readit.key`. Las apps instaladas solo aceptan
actualizaciones firmadas con ella: **guarda una copia de seguridad** (si se pierde, no se pueden
publicar más actualizaciones para quien ya tiene la app). Nunca la subas a git.

Enlace fijo para compartir el instalador:
https://github.com/DRosadoS/readit-releases/releases/latest/download/ReadIt-Instalador.exe

## Atajos del lector

| Tecla | Acción |
|---|---|
| ← → / Re Pág Av Pág / Espacio / rueda | Pasar página |
| Ctrl+F | Buscar en el libro |
| Ctrl+D | Añadir o quitar marcador |
| Ctrl+ + / Ctrl+ − | Tamaño de letra |
| F11 | Pantalla completa |
| Esc | Cerrar panel, nota o selección |

## Estructura

```
src/
  app/        barra de título, diálogos, avisos, raíz
  db/         acceso a SQLite (tauri-plugin-sql)
  library/    biblioteca, importación, colecciones
  reader/     lector: controlador de foliate-js, paneles, estilos
  stats/      estadísticas y gráficos
  vendor/     foliate-js (submódulo git)
src-tauri/    backend Rust: importación de archivos, migraciones, ventana
```

Los scripts que traigan los EPUB se bloquean con la Content Security Policy de la app, como recomienda foliate-js.

## Code signing policy

Free code signing provided by [SignPath.io](https://about.signpath.io), certificate by [SignPath Foundation](https://signpath.org).

Windows installers are built from this repository by GitHub Actions ([`.github/workflows/build.yml`](.github/workflows/build.yml))
and each release is signed only after manual approval.

Team roles:

- Committers and reviewers: [DRosadoS](https://github.com/DRosadoS)
- Approvers: [DRosadoS](https://github.com/DRosadoS)

Contributions from anyone else (pull requests) are reviewed by a committer before they are merged.

## Privacy policy

ReadIt does not collect analytics or telemetry and has no user accounts. Your library, highlights, notes
and reading statistics stay on your computer (`%APPDATA%\com.readit.desktop`). The program connects to
other systems only in these cases:

- **Update checks:** at startup and every 6 hours it downloads `latest.json` from GitHub
  ([DRosadoS/readit-releases](https://github.com/DRosadoS/readit-releases)) and, if you accept an update,
  the new installer. GitHub sees your IP address ([GitHub Privacy Statement](https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement)).
- **Catalog:** only when you open the catalog, search or download a book, it contacts the source you
  choose: Project Gutenberg, Wikisource / Wikimedia ([privacy policy](https://foundation.wikimedia.org/wiki/Policy:Privacy_policy))
  or the OPDS catalogs you add yourself.
- **Discord:** if Discord is running on your computer, ReadIt tells the local Discord app which book you are
  reading and your progress, so it is shown on your Discord profile ([Discord Privacy Policy](https://discord.com/privacy)).
  It can be turned off, or limited to «Reading a book» without the title, in **Settings**.
- **WebView2:** if Microsoft Edge WebView2 is missing, the installer downloads it from Microsoft.

## Licencia

ReadIt es software libre bajo la licencia [GNU GPL v3](LICENSE).

Incluye [foliate-js](https://github.com/johnfactotum/foliate-js) (MIT), con pdf.js (Apache 2.0), zip.js y fflate,
y las fuentes Literata y Atkinson Hyperlegible (SIL Open Font License 1.1).
