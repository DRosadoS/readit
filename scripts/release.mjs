// Publica una versión nueva de ReadIt para que les llegue a quienes ya la tienen instalada.
//
//   npm run release -- 0.2.0 "Qué hay de nuevo (opcional)"
//
// 1. Pone la versión en tauri.conf.json, package.json y Cargo.toml.
// 2. Compila y firma los instaladores con la clave de ~/.tauri/readit.key.
// 3. Crea la release vX.Y.Z en GitHub (DRosadoS/readit-releases) con el instalador,
//    su firma y latest.json, que es lo que consultan las apps instaladas.
// 4. Hace commit de la versión, crea la etiqueta y lo sube al repositorio del código.
//
// Usa la cuenta de GitHub que ya tiene guardada Git (Git Credential Manager).

import { execFileSync, execSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'

const REPO = 'DRosadoS/readit-releases'
const ROOT = join(import.meta.dirname, '..')
const KEY = join(homedir(), '.tauri', 'readit.key')

const [version, ...noteWords] = process.argv.slice(2)
const notes = noteWords.join(' ').trim() || `ReadIt ${version}`

const fail = (msg) => {
  console.error(`\n✖ ${msg}\n`)
  process.exit(1)
}
const step = (msg) => console.log(`\n▶ ${msg}`)

if (!version || !/^\d+\.\d+\.\d+$/.test(version)) fail('Indica la versión nueva, por ejemplo: npm run release -- 0.2.0 "Notas"')
if (!existsSync(KEY)) fail(`No encuentro la clave de firma en ${KEY}. Sin ella no se pueden publicar actualizaciones.`)

const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' }).trim()
if (git('status', '--porcelain')) fail('Hay cambios sin guardar en git. Haz commit antes de publicar.')

// Las migraciones van incrustadas y se validan por checksum: con CRLF (checkout en Windows con
// core.autocrlf) el checksum cambia y las apps ya instaladas no podrían abrir la biblioteca.
const migrationsDir = join(ROOT, 'src-tauri', 'migrations')
for (const name of readdirSync(migrationsDir))
  if (readFileSync(join(migrationsDir, name), 'utf8').includes('\r'))
    fail(`${name} tiene saltos de línea CRLF. Vuelve a sacarlo de git con LF (ver .gitattributes).`)

// --- 1. Versión ---------------------------------------------------------------
const confPath = join(ROOT, 'src-tauri', 'tauri.conf.json')
const conf = JSON.parse(readFileSync(confPath, 'utf8'))
const cmp = (a, b) => a.split('.').map(Number).reduce((r, n, i) => r || n - b.split('.').map(Number)[i], 0)
if (cmp(version, conf.version) <= 0) fail(`La versión nueva (${version}) tiene que ser mayor que la actual (${conf.version}).`)

step(`Versión ${conf.version} → ${version}`)
conf.version = version
writeFileSync(confPath, JSON.stringify(conf, null, 2) + '\n')
const pkgPath = join(ROOT, 'package.json')
const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'))
pkg.version = version
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n')
const cargoPath = join(ROOT, 'src-tauri', 'Cargo.toml')
writeFileSync(cargoPath, readFileSync(cargoPath, 'utf8').replace(/^version = ".*"$/m, `version = "${version}"`))

// --- 2. Compilar y firmar -----------------------------------------------------
step('Compilando y firmando (tarda unos minutos)…')
execSync('npm run tauri build', {
  cwd: ROOT,
  stdio: 'inherit',
  env: { ...process.env, TAURI_SIGNING_PRIVATE_KEY: readFileSync(KEY, 'utf8'), TAURI_SIGNING_PRIVATE_KEY_PASSWORD: '' },
})

const bundle = join(ROOT, 'src-tauri', 'target', 'release', 'bundle')
const setupName = `${conf.productName}_${version}_x64-setup.exe`
const setup = join(bundle, 'nsis', setupName)
const msiName = `${conf.productName}_${version}_x64_en-US.msi`
const msi = join(bundle, 'msi', msiName)
for (const f of [setup, `${setup}.sig`]) if (!existsSync(f)) fail(`No se generó ${f}`)

const download = (name) => `https://github.com/${REPO}/releases/download/v${version}/${name}`
const latest = {
  version,
  notes,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': { signature: readFileSync(`${setup}.sig`, 'utf8').trim(), url: download(setupName) },
  },
}

// --- 3. Release en GitHub -----------------------------------------------------
step(`Publicando v${version} en github.com/${REPO}…`)
const cred = execFileSync('git', ['credential', 'fill'], {
  input: 'protocol=https\nhost=github.com\n\n',
  encoding: 'utf8',
  env: { ...process.env, GCM_INTERACTIVE: 'never' },
})
const token = cred.match(/^password=(.*)$/m)?.[1]
if (!token) fail('Git no tiene guardada ninguna cuenta de GitHub.')
const headers = { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'User-Agent': 'readit-release' }

const res = await fetch(`https://api.github.com/repos/${REPO}/releases`, {
  method: 'POST',
  headers: { ...headers, 'Content-Type': 'application/json' },
  body: JSON.stringify({ tag_name: `v${version}`, name: `ReadIt ${version}`, body: notes }),
})
const release = await res.json()
if (!res.ok) fail(`GitHub rechazó la release: ${release.message ?? res.status}`)

const upload = async (name, data, type) => {
  const url = release.upload_url.replace(/\{.*\}$/, `?name=${encodeURIComponent(name)}`)
  const r = await fetch(url, { method: 'POST', headers: { ...headers, 'Content-Type': type }, body: data })
  if (!r.ok) fail(`No se pudo subir ${name}: ${(await r.json()).message ?? r.status}`)
  console.log(`  ✓ ${name}`)
}
const setupBytes = readFileSync(setup)
await upload(setupName, setupBytes, 'application/octet-stream')
await upload(`${setupName}.sig`, readFileSync(`${setup}.sig`), 'text/plain')
// Nombre fijo para compartir: .../releases/latest/download/ReadIt-Instalador.exe
await upload('ReadIt-Instalador.exe', setupBytes, 'application/octet-stream')
if (existsSync(msi)) await upload(msiName, readFileSync(msi), 'application/octet-stream')
await upload('latest.json', JSON.stringify(latest, null, 2), 'application/json')

// --- 4. Guardar la versión en el repositorio del código -----------------------
step('Guardando la versión en git…')
git('add', 'src-tauri/tauri.conf.json', 'package.json', 'src-tauri/Cargo.toml', 'src-tauri/Cargo.lock')
git('commit', '-m', `Versión ${version}`)
git('tag', `v${version}`)
execFileSync('git', ['push', 'origin', 'HEAD', `v${version}`], { cwd: ROOT, stdio: 'inherit', env: { ...process.env, GCM_INTERACTIVE: 'never' } })

console.log(`\n✔ ReadIt ${version} publicado: ${release.html_url}`)
console.log('  Las apps instaladas lo verán al abrirse (o en «Buscar actualizaciones»).')
console.log(`  Enlace para compartir: https://github.com/${REPO}/releases/latest/download/ReadIt-Instalador.exe\n`)
