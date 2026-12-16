import { Resvg } from '@resvg/resvg-wasm';
import { socialProgress } from './social-progress.js';

export const socialImageRoute = /^\/social\/cr7-(\d{1,5})-(\d{1,5})-(es|en|pt)\.png$/;

const xml = (value) => value.replace(/[&<>]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[char]);

export function renderSocialImage(count, milestone, lang, background, font) {
  const { goals, rest } = socialProgress(count, milestone, lang);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <image href="data:image/jpeg;base64,${background}" width="1200" height="630"/>
    <rect x="60" y="455" width="445" height="136" rx="9" fill="#0e2116" stroke="#719536"/>
    <text x="87" y="513" fill="#f2f4e9" font-family="Barlow Condensed" font-size="49" font-weight="700">${xml(goals)}</text>
    <text x="87" y="561" fill="#d4f63a" font-family="Barlow Condensed" font-size="37" font-weight="700">${xml(rest)}</text>
  </svg>`;
  const resvg = new Resvg(svg, { font: {
    fontBuffers: [new Uint8Array(font)], loadSystemFonts: false, defaultFontFamily: 'Barlow Condensed',
  } });
  try {
    const rendered = resvg.render();
    try {
      return rendered.asPng();
    } finally {
      rendered.free();
    }
  } finally {
    resvg.free();
  }
}
