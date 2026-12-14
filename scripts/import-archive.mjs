import { readFile, writeFile } from 'node:fs/promises';
import { parse } from 'parse5';

const revision = 'https://en.wikipedia.org/w/index.php?title=List_of_senior_career_goals_by_Cristiano_Ronaldo&oldid=1389683161';
const filename = process.argv[2];
const html = filename ? await readFile(filename, 'utf8') : await download(revision);
const document = parse(html);
const children = (node) => node.childNodes ?? [];

function* descendants(node, tag) {
  for (const child of children(node)) {
    if (child.tagName === tag) yield child;
    yield* descendants(child, tag);
  }
}

function plainText(node) {
  if (node.nodeName === '#text') return node.value;
  if (['sup', 'style', 'script'].includes(node.tagName)) return '';
  return children(node).map(plainText).join('');
}

const clean = (node) => plainText(node).replace(/\s+/g, ' ').trim();
const caption = [...descendants(document, 'caption')].find((node) =>
  clean(node) === 'All senior career goals scored by Cristiano Ronaldo');
if (!caption) throw new Error('No se encontró la tabla de goles sénior.');

const carried = Array(8).fill(null);
const goals = [];
for (const row of descendants(caption.parentNode, 'tr')) {
  const cells = children(row).filter(({ tagName }) => ['th', 'td'].includes(tagName));
  if (!/^\d+$/.test(clean(cells[0] ?? {}))) continue;
  let index = 0;
  const values = carried.map((entry, column) => {
    if (entry?.remaining > 0) {
      entry.remaining -= 1;
      return entry.value;
    }
    const cell = cells[index++];
    if (!cell) throw new Error(`Columna ${column + 1} ausente en el gol ${goals.length + 1}.`);
    const value = clean(cell);
    const span = Number(cell.attrs.find((attr) => attr.name === 'rowspan')?.value ?? 1);
    carried[column] = { value, remaining: span - 1 };
    return value;
  });

  const [ordinal, rawDate, venue, team, opponent, score, result, competition] = values;
  const number = Number(ordinal);
  const timestamp = Date.parse(`${rawDate} 00:00 UTC`);
  if (number !== goals.length + 1 || !Number.isFinite(timestamp) || !team || !opponent || !competition) {
    throw new Error(`Fila histórica inesperada en el gol ${number}: ${values.join(' | ')}`);
  }
  const date = new Date(timestamp).toISOString().slice(0, 10);
  goals.push({ number, date, team, opponent, score, result, competition, venue });
}

if (goals.length !== 988 || goals[0].date !== '2002-10-07' || goals.at(-1).date !== '2026-12-04') {
  throw new Error(`La revisión fijada produjo ${goals.length} filas o fechas inesperadas.`);
}

const formatted = goals.map((goal) => '    ' + JSON.stringify(goal)).join(',\n');
await writeFile(new URL('../data/goals.json', import.meta.url),
  `{\n  "source": "${revision}",\n  "license": "https://creativecommons.org/licenses/by-sa/4.0/",\n  "goals": [\n${formatted}\n  ]\n}\n`);
console.log(`${goals.length} goles importados, del ${goals[0].date} al ${goals.at(-1).date}.`);

async function download(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(20_000) });
  if (!response.ok) throw new Error(`Wikipedia respondió HTTP ${response.status}.`);
  return response.text();
}
