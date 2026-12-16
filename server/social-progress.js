import { locales } from '../public/i18n.js';

const phrases = {
  es: [(goals, target) => `${goals} de ${target} goles`, (percent) => `Le falta el ${percent} %`],
  en: [(goals, target) => `${goals} of ${target} goals`, (percent) => `${percent}% to go`],
  pt: [(goals, target) => `${goals} de ${target} golos`, (percent) => `Falta ${percent}%`],
};

export function socialProgress(count, milestone, lang) {
  const tag = locales[lang].tag;
  const group = new Intl.NumberFormat(tag, { useGrouping: 'always' });
  const percent = new Intl.NumberFormat(tag, { maximumFractionDigits: 2 });
  const [tally, remaining] = phrases[lang];
  const goals = tally(group.format(count), group.format(milestone));
  const rest = remaining(percent.format(Math.max(0, milestone - count) * 100 / milestone));
  return {
    title: `Cristiano Ronaldo: ${goals}`,
    description: `${rest}.`,
    goals, rest,
    path: `/social/cr7-${count}-${milestone}-${lang}.png`,
  };
}
