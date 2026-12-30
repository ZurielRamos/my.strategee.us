/**
 * Genera las imágenes de cabecera, templates.json (payload de Meta) y README.md.
 * Uso: node docs/whatsapp-templates/build.mjs   (usa sharp de app/node_modules)
 */
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { templates, ACCENTS, FOOTER, APP_URL } from './catalog.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const sharp = createRequire(import.meta.url)(resolve(here, '../../app/node_modules/sharp'));
const mark = readFileSync(resolve(here, '../../app/src/assets/icono-strategee.png'));
mkdirSync(resolve(here, 'images'), { recursive: true });

const W = 1200, H = 628; // 1,91:1, formato recomendado por Meta para cabeceras de imagen
const NAVY = '#1b3a5f', TEAL = '#0e8aa0', CYAN = '#5bc4d6';
const FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif";

/** Íconos de trazo (cuadrícula de 24 px). */
const ICONS = {
  check: '<polyline points="20 6 9 17 4 12"/>',
  x: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
  ban: '<circle cx="12" cy="12" r="10"/><line x1="4.93" y1="4.93" x2="19.07" y2="19.07"/>',
  lock: '<rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/><polyline points="9 12 11 14 15 10"/>',
  userPlus: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><line x1="20" y1="8" x2="20" y2="14"/><line x1="23" y1="11" x2="17" y2="11"/>',
  userCheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="8.5" cy="7" r="4"/><polyline points="17 11 19 13 23 9"/>',
  fileCheck: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><polyline points="9 15 11 17 15 13"/>',
  book: '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',
  alert: '<path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/>',
  gift: '<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>',
  activity: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',
};

const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function svg({ icon, accent, chip, title, subtitle }) {
  const color = ACCENTS[accent];
  const chipW = chip.length * 15 + 56;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#f6fafc"/><stop offset="1" stop-color="#dbf0f5"/></linearGradient>
    <linearGradient id="brand" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${NAVY}"/><stop offset="0.55" stop-color="${TEAL}"/><stop offset="1" stop-color="${CYAN}"/></linearGradient>
    <linearGradient id="soft" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="${TEAL}" stop-opacity="0.18"/><stop offset="1" stop-color="${CYAN}" stop-opacity="0.04"/></linearGradient>
    <filter id="shadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="18" stdDeviation="22" flood-color="${NAVY}" flood-opacity="0.28"/></filter>
  </defs>
  <rect width="${W}" height="${H}" fill="url(#bg)"/>
  <circle cx="1080" cy="40" r="330" fill="url(#soft)"/>
  <circle cx="1180" cy="620" r="210" fill="url(#soft)"/>
  <rect x="0" y="${H - 14}" width="${W}" height="14" fill="url(#brand)"/>

  <!-- ilustración -->
  <circle cx="900" cy="300" r="205" fill="url(#brand)" filter="url(#shadow)"/>
  <circle cx="900" cy="300" r="205" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="3"/>
  <circle cx="900" cy="300" r="258" fill="none" stroke="${TEAL}" stroke-opacity="0.25" stroke-width="2" stroke-dasharray="3 12"/>
  <g transform="translate(900 300) scale(7.4) translate(-12 -12)" fill="none" stroke="#fff" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[icon]}</g>
  <circle cx="1040" cy="170" r="42" fill="${color}" stroke="#fff" stroke-width="8"/>
  <circle cx="1040" cy="170" r="12" fill="#fff"/>

  <!-- marca -->
  <text x="124" y="96" font-family="${FONT}" font-size="30" font-weight="700" letter-spacing="5" fill="${NAVY}">STRATEGEE</text>
  <text x="124" y="124" font-family="${FONT}" font-size="22" font-weight="500" letter-spacing="9" fill="${TEAL}">GROUP</text>

  <!-- texto -->
  <rect x="64" y="212" width="${chipW}" height="48" rx="24" fill="${color}"/>
  <text x="${64 + chipW / 2}" y="245" text-anchor="middle" font-family="${FONT}" font-size="22" font-weight="700" letter-spacing="3" fill="#fff">${esc(chip)}</text>
  <text x="64" y="352" font-family="${FONT}" font-size="76" font-weight="800" fill="${NAVY}">${esc(title[0])}</text>
  <text x="64" y="436" font-family="${FONT}" font-size="76" font-weight="800" fill="${TEAL}">${esc(title[1])}</text>
  <text x="64" y="500" font-family="${FONT}" font-size="30" fill="#51647a">${esc(subtitle)}</text>
</svg>`;
}

async function renderImage(t) {
  const logo = await sharp(mark).resize({ height: 84 }).toBuffer();
  await sharp(Buffer.from(svg(t.image)))
    .composite([{ input: logo, left: 64, top: 52 }])
    .png({ compressionLevel: 9 })
    .toFile(resolve(here, 'images', `${t.name}.png`));
}

/** Plantilla en el formato de la API de Meta (POST /{waba-id}/message_templates). */
function metaPayload(t) {
  const components = [];
  if (t.image) {
    components.push({ type: 'HEADER', format: 'IMAGE', example: { header_handle: [`__SUBIR__images/${t.name}.png`] } });
  } else if (t.header) {
    components.push({ type: 'HEADER', format: t.header.format, example: { header_handle: [`__SUBIR__${t.header.sample}`] } });
  }
  const body = { type: 'BODY', text: t.body };
  if (t.bodyExamples.length) body.example = { body_text: [t.bodyExamples] };
  components.push(body, { type: 'FOOTER', text: FOOTER });
  if (t.buttons.length) {
    components.push({
      type: 'BUTTONS',
      buttons: t.buttons.map(b => ({
        type: 'URL', text: b.text, url: b.url,
        ...(b.example ? { example: [b.example] } : {}),
      })),
    });
  }
  return { name: t.name, language: 'es', category: t.category, components };
}

function checks(t) {
  const errors = [];
  if (!/^[a-z0-9_]+$/.test(t.name)) errors.push('nombre inválido');
  if (t.body.length > 1024) errors.push('cuerpo > 1024');
  if (FOOTER.length > 60) errors.push('pie > 60');
  if (/^\{\{|\}\}$/.test(t.body.trim())) errors.push('el cuerpo empieza o termina en variable');
  const vars = new Set(t.body.match(/\{\{\d+\}\}/g) ?? []);
  if (vars.size !== t.bodyExamples.length) errors.push('ejemplos ≠ variables');
  if (t.buttons.length > 2) errors.push('más de 2 botones URL');
  t.buttons.forEach(b => { if (b.text.length > 25) errors.push(`botón "${b.text}" > 25`); });
  return errors;
}

const SOURCE_LABEL = {
  employeeFirstName: 'nombre del empleado', requestType: 'tipo de solicitud', reviewerComment: 'comentario de quien revisó',
  requesterName: 'nombre de quien hizo la solicitud',
};

function readme() {
  const groups = [...new Set(templates.map(t => t.group))];
  const out = [`# Plantillas de WhatsApp de My Strategee

Plantillas para enviar por Smarter. Todas están en español (\`es\`), con pie "${FOOTER}" y botones de enlace hacia la app (${APP_URL}).
Para usarlas hay que crearlas en Meta con **Smarter → Plantillas**, subir la imagen de cabecera de cada una y esperar la aprobación.

- \`catalog.mjs\`: textos, botones y datos de cada imagen. Es la fuente única.
- \`build.mjs\`: regenera \`images/\`, \`templates.json\` y este archivo (\`node docs/whatsapp-templates/build.mjs\`).
- \`templates.json\`: payload de Meta de cada plantilla. En \`header_handle\` el valor \`__SUBIR__…\` indica el archivo que hay que subir y reemplazar por el identificador que devuelve Meta.

**Formato usado:** negrita \`*texto*\`, cursiva \`_texto_\`, emojis, saltos de línea y variables \`{{n}}\` con ejemplo. Las cabeceras son imágenes de 1200×628 px (1,91:1) con la marca de Strategee. Los botones son de URL: los de ruta variable llevan \`{{1}}\` al final del enlace.

> Las plantillas de contraseña usan categoría UTILITY. La categoría AUTHENTICATION de Meta solo admite códigos de un solo uso, sin imagen ni enlaces.
`];
  for (const g of groups) {
    out.push(`\n## ${g}\n`);
    for (const t of templates.filter(x => x.group === g)) {
      out.push(`### \`${t.name}\` · ${t.category}\n`);
      out.push(`${t.useCase}${t.wired ? '' : ' **Aún no hay evento en el código que la envíe.**'}\n`);
      if (t.image) out.push(`![${t.name}](images/${t.name}.png)\n`);
      if (t.header?.format === 'DOCUMENT') out.push(`**Cabecera:** documento PDF (se adjunta al enviar, por ejemplo \`${t.header.sample}\`).\n`);
      out.push('```text\n' + t.body.replace(/\{\{(\d)\}\}/g, '{{$1}}') + '\n```');
      out.push(`_${FOOTER}_\n`);
      if (t.bodyExamples.length) out.push(`**Variables:** ${t.bodyExamples.map((e, i) => `{{${i + 1}}} = "${e}"${t.variables ? ` (${SOURCE_LABEL[t.variables[i]]})` : ''}`).join(' · ')}\n`);
      if (t.buttons.length) out.push(`**Botones:** ${t.buttons.map(b => `[${b.text}] → \`${b.url}\``).join(' · ')}\n`);
      if (t.notificationKey) out.push(`**Clave en Ajustes:** \`${t.notificationKey}\`\n`);
    }
  }
  return out.join('\n');
}

let failed = false;
for (const t of templates) {
  const errs = checks(t);
  if (errs.length) { failed = true; console.error(`✗ ${t.name}: ${errs.join(', ')}`); }
  if (t.image) await renderImage(t);
}
if (failed) process.exit(1);
writeFileSync(resolve(here, 'templates.json'), JSON.stringify(templates.map(metaPayload), null, 2) + '\n');
writeFileSync(resolve(here, 'README.md'), readme());
console.log(`${templates.length} plantillas, ${templates.filter(t => t.image).length} imágenes`);
