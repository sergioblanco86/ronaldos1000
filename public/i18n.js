export const locales = {
  es: { name: 'Español', tag: 'es-CO' },
  en: { name: 'English', tag: 'en-US' },
  pt: { name: 'Português', tag: 'pt-PT' },
};

export const language = (value) => Object.hasOwn(locales, value) ? value : 'es';

const copy = {
  skip: ['Ir al contenido', 'Skip to content', 'Saltar para o conteúdo'],
  home: ['Inicio', 'Home', 'Início'],
  homeLink: ['CR7 / 1000, inicio', 'CR7 / 1000, home', 'CR7 / 1000, início'],
  nav: ['Navegación principal', 'Main navigation', 'Navegação principal'],
  match: ['Partido', 'Match', 'Jogo'],
  menu: ['Menú', 'Menu', 'Menu'],
  history: ['Historial', 'Archive', 'Histórico'],
  goalHistory: ['Historial de goles', 'Goal archive', 'Histórico de golos'],
  recentGoals: ['Goles recientes', 'Recent goals', 'Golos recentes'],
  openArchive: ['Ver historial completo', 'View full archive', 'Ver histórico completo'],
  language: ['Idioma', 'Language', 'Idioma'],
  independent: ['Proyecto independiente', 'Independent project', 'Projeto independente'],
  sources: ['Fuentes y metodología', 'Sources and methodology', 'Fontes e metodologia'],
  toward: ['Rumbo a los mil', 'Road to a thousand', 'A caminho dos mil'],
  reached: ['Llegó a los mil', 'He reached a thousand', 'Chegou aos mil'],
  target: ['de {number} goles de carrera', 'of {number} career goals', 'de {number} golos na carreira'],
  progress: ['Progreso hacia los {number} goles', 'Progress towards {number} goals', 'Progresso rumo aos {number} golos'],
  achieved: ['Meta alcanzada', 'Milestone reached', 'Meta alcançada'],
  remainingOne: ['1 gol para la meta', '1 goal to go', 'Falta 1 golo'],
  remainingMany: ['{number} goles para la meta', '{number} goals to go', 'Faltam {number} golos'],
  inProgress: ['Partido en curso', 'Match in progress', 'Jogo a decorrer'],
  delayed: ['Datos demorados', 'Updates delayed', 'Atualização em atraso'],
  connecting: ['Consultando marcador', 'Checking the score', 'A consultar o resultado'],
  observed: ['Último marcador verificado', 'Last verified score', 'Último resultado verificado'],
  archiveMode: ['Modo archivo', 'Archive mode', 'Modo histórico'],
  noMatch: ['Sin partido en curso', 'No match in progress', 'Sem jogo a decorrer'],
  lastGoal: ['Último gol', 'Latest goal', 'Último golo'],
  lastReported: ['Último gol reportado', 'Latest reported goal', 'Último golo reportado'],
  lastConfirmed: ['Último gol confirmado', 'Latest confirmed goal', 'Último golo confirmado'],
  scoreAtGoal: ['Marcador al gol', 'Score at the time', 'Resultado no momento'],
  goalAndVideo: ['Ver gol y video', 'See goal and video', 'Ver golo e vídeo'],
  goalDetails: ['Ver ficha del gol', 'View goal details', 'Ver ficha do golo'],
  goal: ['Gol', 'Goal', 'Golo'],
  date: ['Fecha', 'Date', 'Data'],
  shot: ['Remate', 'Finish', 'Remate'],
  simulatedGoal: ['Gol simulado', 'Simulated goal', 'Golo simulado'],
  liveDemo: ['Simulación en directo', 'Live simulation', 'Simulação em direto'],
  possibleVar: ['Posible gol de Cristiano · Revisión del VAR', 'Possible Ronaldo goal · VAR review', 'Possível golo de Cristiano · Revisão do VAR'],
  ronaldoGoal: ['Gol de Cristiano Ronaldo', 'Cristiano Ronaldo scores', 'Golo de Cristiano Ronaldo'],
  timeline: ['Minuto a minuto', 'Minute by minute', 'Minuto a minuto'],
  watchAction: ['Ver', 'Watch', 'Ver'],
  watchClose: ['Cerrar', 'Close', 'Fechar'],
  venuePending: ['Estadio por confirmar', 'Venue to be confirmed', 'Estádio por confirmar'],
  watchCountry: ['País de transmisión', 'Broadcast country', 'País da transmissão'],
  watchOtherCountry: ['Otro país', 'Other country', 'Outro país'],
  watchUnlisted: ['La guía local aún no publica canales para este partido.', 'Local TV listings haven’t published channels for this match yet.', 'O guia local ainda não publicou canais para este jogo.'],
  watchUnconfirmed: ['Canales del partido por confirmar.', 'Match broadcasters are yet to be confirmed.', 'Canais do jogo por confirmar.'],
  watchDirectory: ['Guía por país', 'TV listings by country', 'Guia por país'],
  watchGuide: ['Guía oficial de la competición', 'Official competition TV guide', 'Guia oficial da competição'],
  broadcastTv: ['Canal TV', 'TV channel', 'Canal TV'],
  broadcastStream: ['Plataforma', 'Streaming', 'Plataforma'],
  watch: ['Dónde ver', 'Where to watch', 'Onde ver'],
  reset: ['Reiniciar', 'Reset', 'Reiniciar'],
  confirm: ['Confirmar gol', 'Confirm goal', 'Confirmar golo'],
  live: ['En directo', 'Live', 'Em direto'],
  snapshot: ['Última lectura', 'Latest update', 'Última atualização'],
  halfTime: ['Descanso', 'Half-time', 'Intervalo'],
  fullTime: ['Finalizado', 'Full time', 'Terminado'],
  nextMatch: ['Próximo partido', 'Next match', 'Próximo jogo'],
  upcomingNav: ['Próximos', 'Upcoming', 'Próximos'],
  upcomingMatches: ['Próximos partidos', 'Upcoming matches', 'Próximos jogos'],
  localTime: ['Tu hora local', 'Your local time', 'A tua hora local'],
  lineupPending: ['Convocatoria pendiente', 'Squad confirmation pending', 'Convocatória pendente'],
  ronaldoListed: ['Cristiano convocado', 'Cristiano in the squad', 'Cristiano convocado'],
  ronaldoOut: ['Cristiano no convocado', 'Cristiano not in the squad', 'Cristiano não convocado'],
  ronaldoStarter: ['Cristiano titular', 'Cristiano starts', 'Cristiano titular'],
  ronaldoBench: ['Cristiano suplente', 'Cristiano on the bench', 'Cristiano suplente'],
  calendarSource: ['Fuente del calendario', 'Schedule source', 'Fonte do calendário'],
  noUpcomingMatches: ['Por ahora no hay próximos partidos verificados.', 'There are no verified upcoming matches yet.', 'Ainda não há próximos jogos verificados.'],
  backupSources: [
    'Si API-Football falla, consultamos {espn}. Para la Supercopa saudí también consultamos {fotmob}.',
    'If API-Football fails, we check {espn}. We also check {fotmob} for the Saudi Super Cup.',
    'Se a API-Football falhar, consultamos a {espn}. Para a Supertaça saudita também consultamos o {fotmob}.',
  ],
  calendarRules: ['El calendario combina los partidos publicados por los organizadores con los datos de los proveedores. Marcamos a Cristiano como convocado cuando aparece entre los titulares o suplentes de la planilla del partido.', 'The schedule combines fixtures published by organizers with data from our providers. Cristiano is marked as in the squad once he appears in the match’s starting XI or on the bench.', 'O calendário combina jogos publicados pelos organizadores com dados dos fornecedores. Cristiano é assinalado como convocado quando figura entre os titulares ou suplentes na ficha de jogo.'],
  possible: ['Posible gol de Cristiano Ronaldo', 'Possible Cristiano Ronaldo goal', 'Possível golo de Cristiano Ronaldo'],
  goalByNumber: ['Gol #{number} de Cristiano Ronaldo', 'Cristiano Ronaldo’s goal #{number}', 'Golo #{number} de Cristiano Ronaldo'],
  following: ['Siguiendo a Cristiano Ronaldo', 'Following Cristiano Ronaldo', 'A acompanhar Cristiano Ronaldo'],
  pending: ['La jugada o la atribución está pendiente de confirmación.', 'The goal or scorer is awaiting confirmation.', 'A jogada ou a autoria do golo aguarda confirmação.'],
  provider: ['Reportado por el proveedor', 'Reported by the data provider', 'Reportado pelo fornecedor de dados'],
  confirmed: ['Gol confirmado', 'Goal confirmed', 'Golo confirmado'],
  whenUpdated: ['El contador se actualiza cuando el marcador y los eventos coinciden.', 'The goal count updates once the score and match events agree.', 'O contador é atualizado quando o resultado e os eventos do jogo coincidem.'],
  scoreboard: ['Marcador del partido', 'Match score', 'Resultado do jogo'],
  penalties: ['Penales', 'Penalties', 'Penáltis'],
  inPlaySnapshot: ['Marcador observado durante el partido. Resultado final pendiente de verificación.', 'Score recorded during the match. The final result is pending verification.', 'Resultado registado durante o jogo. Resultado final por confirmar.'],
  openLive: ['Abrir marcador en vivo', 'Open live scores', 'Abrir resultado em direto'],
  scoreSource: ['Fuente del marcador', 'Score source', 'Fonte do resultado'],
  widget: ['Marcador de Sofascore', 'Sofascore scoreboard', 'Resultado no Sofascore'],
  openSofa: ['Abrir el partido en Sofascore', 'Open match on Sofascore', 'Abrir o jogo no Sofascore'],
  lastMatch: ['Último partido', 'Last match', 'Último jogo'],
  liveNav: ['En vivo', 'Live', 'Em direto'],
  followMatch: ['Seguimiento del partido', 'Match updates', 'Acompanhamento do jogo'],
  matchStatusPending: ['Marcador pendiente de confirmación', 'Score awaiting confirmation', 'Resultado por confirmar'],
  resetDemo: ['Reiniciar simulación', 'Reset simulation', 'Reiniciar simulação'],
  confirmDemo: ['Confirmar gol en la demo', 'Confirm goal in the demo', 'Confirmar golo na demonstração'],
  delayedNotice: ['El marcador en vivo lleva retraso.', 'The live score is delayed.', 'O resultado em direto está atrasado.'],
  exitDemo: ['Salir de la simulación', 'Exit simulation', 'Sair da simulação'],
  matchDemo: ['Simulación de partido', 'Match simulation', 'Simulação de jogo'],
  noEvents: ['Todavía no hay eventos publicados para este partido.', 'No match events have been published yet.', 'Ainda não foram publicados eventos para este jogo.'],
  viewSofa: ['Ver ficha de Sofascore', 'View Sofascore match details', 'Ver ficha do jogo no Sofascore'],
  original: ['Ver video completo', 'Watch full video', 'Ver vídeo completo'],
  viewVideo: ['Ver video de referencia', 'Watch source video', 'Ver vídeo de referência'],
  videoPending: ['Video por verificar', 'Video pending verification', 'Vídeo por confirmar'],
  alternateVideo: ['Otra fuente de video', 'Alternative video source', 'Outra fonte de vídeo'],
  playGoal: ['Ver fragmento del gol #{number}', 'Play excerpt for goal #{number}', 'Ver excerto do golo #{number}'],
  playFromGoal: ['Ver desde el gol #{number}', 'Watch from goal #{number}', 'Ver a partir do golo #{number}'],
  videoMayIncludeOtherGoals: ['El video puede incluir otros goles.', 'The video may include other goals.', 'O vídeo pode incluir outros golos.'],
  goalNumber: ['Gol #{number}', 'Goal #{number}', 'Golo #{number}'],
  unverified: ['Remate sin verificar', 'Finish not verified', 'Remate por confirmar'],
  scoreWhen: ['Marcador al anotar', 'Score after the goal', 'Resultado após o golo'],
  viewSource: ['Consultar fuente', 'View source', 'Consultar fonte'],
  finishSource: ['Fuente del remate', 'Finish source', 'Fonte do remate'],
  previousGoal: ['Gol anterior, número {number}', 'Previous goal, number {number}', 'Golo anterior, número {number}'],
  nextGoal: ['Gol siguiente, número {number}', 'Next goal, number {number}', 'Golo seguinte, número {number}'],
  previous: ['Anterior', 'Previous', 'Anterior'],
  next: ['Siguiente', 'Next', 'Seguinte'],
  requestError: ['No se pudo cargar la información.', 'The information could not be loaded.', 'Não foi possível carregar a informação.'],
  archiveIntro: ['Explora desde su primer gol con el Sporting hasta el último con Al Nassr.', 'Explore every goal from his first for Sporting to his latest for Al Nassr.', 'Explora todos os golos, do primeiro pelo Sporting ao mais recente pelo Al Nassr.'],
  searchGoals: ['Buscar goles', 'Search goals', 'Pesquisar golos'],
  searchPlaceholder: ['Buscar por gol, rival o año', 'Search by goal, opponent, or year', 'Pesquisar por golo, adversário ou ano'],
  filterGoals: ['Filtros', 'Filters', 'Filtros'],
  allTeams: ['Todos', 'All teams', 'Todas'],
  allCompetitions: ['Todas', 'All competitions', 'Todas'],
  allFinishes: ['Todos', 'All goal types', 'Todos'],
  backToResults: ['Volver a los resultados', 'Back to results', 'Voltar aos resultados'],
  team: ['Equipo', 'Team', 'Equipa'],
  competition: ['Competición', 'Competition', 'Competição'],
  finish: ['Tipo de gol', 'Goal type', 'Tipo de golo'],
  order: ['Orden de los goles', 'Sort goals', 'Ordenar golos'],
  recent: ['Más recientes', 'Newest first', 'Mais recentes'],
  oldest: ['Más antiguos', 'Oldest first', 'Mais antigos'],
  results: ['Resultados', 'Results', 'Resultados'],
  searching: ['Buscando goles…', 'Looking up goals…', 'A procurar golos…'],
  archiveNote: ['Los tipos de remate, minutos y videos se muestran cuando hay una fuente verificable.', 'Finish types, minutes, and videos appear when a verifiable source is available.', 'Os tipos de remate, minutos e vídeos são apresentados quando existe uma fonte verificável.'],
  aboutArchive: ['Acerca del archivo', 'About the archive', 'Sobre o histórico'],
  oneResult: ['{number} gol', '{number} goal', '{number} golo'],
  manyResults: ['{number} goles', '{number} goals', '{number} golos'],
  pagination: ['Paginación', 'Pagination', 'Paginação'],
  page: ['Página {current} de {total}', 'Page {current} of {total}', 'Página {current} de {total}'],
  noResults: ['Sin resultados', 'No results', 'Sem resultados'],
  adjustResults: ['Prueba con otro rival, un número de gol o menos filtros.', 'Try another opponent, a goal number, or fewer filters.', 'Experimenta outro adversário, um número de golo ou menos filtros.'],
  clearFilters: ['Limpiar filtros', 'Clear filters', 'Limpar filtros'],
  goalError: ['No se pudo abrir ese gol. Selecciona otro en el historial.', 'That goal could not be opened. Pick another in the archive.', 'Não foi possível abrir esse golo. Escolhe outro no histórico.'],
  archiveError: ['Error al consultar el historial', 'Archive unavailable', 'Histórico indisponível'],
  resultsError: ['No se pudieron cargar los goles.', 'Goals could not be loaded.', 'Não foi possível carregar os golos.'],
  retry: ['Reintentar', 'Try again', 'Tentar novamente'],
  whatCounts: ['Qué goles contamos', 'Which goals count', 'Que golos são contabilizados'],
  rules: ['Goles de los primeros equipos en competiciones oficiales y de la selección mayor de Portugal, incluidos sus amistosos oficiales. El contador de carrera excluye las tandas de penales, los goles anulados y los autogoles.', 'The count includes senior club goals in official competitions and goals for the Portugal senior national team, including official friendlies. Penalty shootouts, disallowed goals, and own goals are excluded.', 'Contam os golos pelas equipas principais em competições oficiais e pela seleção principal de Portugal, incluindo amigáveis oficiais. A contagem exclui desempates por penáltis, golos anulados e autogolos.'],
  verifiedHistory: ['Historial y último gol verificado', 'Archive and latest verified goal', 'Histórico e último golo verificado'],
  wikipedia: ['Lista de goles sénior de Cristiano Ronaldo en Wikipedia', 'Wikipedia’s list of Cristiano Ronaldo’s senior career goals', 'Lista de golos sénior de Cristiano Ronaldo na Wikipédia'],
  archiveSource: ['El archivo inicial contiene {count} registros normalizados hasta el {cutoff}, adaptados de {wiki}, bajo {license}. Los goles verificados que se añaden después del corte citan su propia fuente. Las fichas indican cuando falta confirmar el tipo de remate.', 'The archive begins with {count} normalized records through {cutoff}, adapted from {wiki} under {license}. Verified goals added after that date have their own sources. The goal details indicate when the finish is unverified.', 'O histórico inicial contém {count} registos normalizados até {cutoff}, adaptados de {wiki}, sob a licença {license}. Os golos verificados adicionados depois dessa data têm fontes próprias. A ficha indica quando o remate está por confirmar.'],
  liveSources: ['Marcador y goles en directo', 'Live scores and goals', 'Resultados e golos em direto'],
  providerRules: ['Cuando está conectado, el servidor consulta {api} y compara los eventos con el marcador. Una corrección se refleja en el contador y en la ficha del partido.', 'When connected, the server checks {api} and reconciles match events with the score. Corrections appear in the goal count and match details.', 'Quando está ligado, o servidor consulta a {api} e compara os eventos com o resultado. As correções são refletidas no contador e na ficha do jogo.'],
  lastUpdate: ['Última consulta correcta: {time}.', 'Last successful check: {time}.', 'Última consulta bem-sucedida: {time}.'],
  videoSources: ['Video y transmisión', 'Video and broadcasting', 'Vídeo e transmissão'],
  videoRules: ['Los clips provienen de medios y canales que publican el material. «Dónde ver» abre las opciones oficiales por territorio. El retrato de la portada se generó con IA para el proyecto.', 'Clips come from the outlets and channels that published them. “Where to watch” lists official options by region. The homepage portrait was generated with AI for this project.', 'Os vídeos provêm dos meios e canais que os publicaram. «Onde ver» apresenta as opções oficiais por território. O retrato da página inicial foi criado com IA para este projeto.'],
  scoreboardError: ['Marcador no disponible', 'Score unavailable', 'Resultado indisponível'],
  dataError: ['Datos no disponibles', 'Data unavailable', 'Dados indisponíveis'],
  reloadHelp: ['Recarga la página para volver a consultar el historial.', 'Reload the page to try again.', 'Recarrega a página para tentar novamente.'],
  reload: ['Recargar', 'Reload', 'Recarregar'],
  goalBy: ['Gol de {player}', '{player} scores', 'Golo de {player}'],
  assistBy: ['Asistencia de {player}', 'Assist by {player}', 'Assistência de {player}'],
  providerGoal: ['Gol de Cristiano Ronaldo con asistencia de {player}.', 'Cristiano Ronaldo scores, assisted by {player}.', 'Cristiano Ronaldo marca, com assistência de {player}.'],
};

const order = { es: 0, en: 1, pt: 2 };
export function message(locale, key, values = {}) {
  return copy[key][order[language(locale)]].replace(/\{(\w+)\}/g, (_, name) => values[name] ?? '');
}

const labels = {
  'Derecha': ['Right foot', 'Pé direito'],
  'Izquierda': ['Left foot', 'Pé esquerdo'],
  'Cabeza': ['Header', 'Cabeceamento'],
  'Chilena': ['Bicycle kick', 'Pontapé de bicicleta'],
  'Córner': ['Corner', 'Canto'],
  'Penal': ['Penalty', 'Penálti'],
  'Tiro libre': ['Free kick', 'Livre direto'],
  'Muslo': ['Thigh', 'Coxa'],
  'Espalda': ['Back', 'Costas'],
  'Desvío con el cuerpo': ['Deflection off the body', 'Desvio com o corpo'],
  'Sin clasificar': ['Unclassified', 'Por classificar'],
  'Liga saudí': ['Saudi Pro League', 'Liga Saudita'],
  'Liga portuguesa': ['Portuguese league', 'Liga portuguesa'],
  'Champions de Asia': ['AFC Champions League', 'Liga dos Campeões da AFC'],
  'Champions de Asia Élite': ['AFC Champions League Elite', 'Liga dos Campeões de Elite da AFC'],
  'Champions de Asia 2': ['AFC Champions League Two', 'Liga dos Campeões 2 da AFC'],
  'Supercopa saudí': ['Saudi Super Cup', 'Supertaça Saudita'],
  'Copa del Rey saudí': ['Saudi King’s Cup', 'Taça do Rei da Arábia Saudita'],
  'Amistoso oficial de selección': ['Official international friendly', 'Amigável oficial de seleções'],
  'Liga de Naciones UEFA': ['UEFA Nations League', 'Liga das Nações da UEFA'],
  'Champions League': ['UEFA Champions League', 'Liga dos Campeões da UEFA'],
  'UEFA Champions League': ['UEFA Champions League', 'Liga dos Campeões da UEFA'],
  'AFC Champions League': ['AFC Champions League', 'Liga dos Campeões da AFC'],
  'AFC Champions League Elite': ['AFC Champions League Elite', 'Liga dos Campeões de Elite da AFC'],
  'AFC Champions League Two': ['AFC Champions League Two', 'Liga dos Campeões 2 da AFC'],
  'UEFA Nations League': ['UEFA Nations League', 'Liga das Nações da UEFA'],
  'International friendly': ['International friendly', 'Amigável internacional'],
  '2017 FIFA Confederations Cup': ['2017 FIFA Confederations Cup', 'Taça das Confederações da FIFA 2017'],
  "King's Cup": ['Saudi King’s Cup', 'Taça do Rei da Arábia Saudita'],
  'Gol': ['Goal', 'Golo'],
  'Gol de penal': ['Penalty goal', 'Golo de penálti'],
  'Gol en revisión': ['Goal under review', 'Golo em revisão'],
  'Inicio del partido': ['Kick-off', 'Início do jogo'],
  'Inicio del segundo tiempo': ['Second half begins', 'Início da segunda parte'],
  'Gol con autor por confirmar': ['Goal scorer to be confirmed', 'Autor do golo por confirmar'],
  'Final del partido': ['Full time', 'Fim do jogo'],
  'Tarjeta amarilla': ['Yellow card', 'Cartão amarelo'],
  'Tarjeta roja': ['Red card', 'Cartão vermelho'],
  'Segunda amarilla': ['Second yellow card', 'Segundo cartão amarelo'],
  'Sustitución': ['Substitution', 'Substituição'],
  'Gol anulado': ['Goal disallowed', 'Golo anulado'],
  'Gol anulado por el VAR': ['Goal disallowed by VAR', 'Golo anulado pelo VAR'],
  'Gol confirmado por el VAR': ['Goal confirmed by VAR', 'Golo confirmado pelo VAR'],
  'Revisión del VAR': ['VAR review', 'Revisão do VAR'],
  'Posible gol de Cristiano Ronaldo': ['Possible Cristiano Ronaldo goal', 'Possível golo de Cristiano Ronaldo'],
  'Gol de Cristiano Ronaldo': ['Cristiano Ronaldo scores', 'Golo de Cristiano Ronaldo'],
  'Autogol': ['Own goal', 'Autogolo'],
  'Descanso': ['Half-time', 'Intervalo'],
  'Recuerdo del Sporting en A Bola': ['Sporting retrospective in A Bola', 'Recordação do Sporting em A Bola'],
  'Resumen de UEFA': ['UEFA highlights', 'Resumo da UEFA'],
  'Canal oficial de Al Nassr': ['Al Nassr’s official channel', 'Canal oficial do Al Nassr'],
  'Resumen oficial de la Saudi Pro League': ['Official Saudi Pro League highlights', 'Resumo oficial da Liga Saudita'],
  'Jugada publicada por Thmanyah Sports': ['Goal clip published by Thmanyah Sports', 'Jogada publicada pela Thmanyah Sports'],
  'UEFA Champions League qualifying': ['UEFA Champions League qualifying', 'Qualificação para a Liga dos Campeões da UEFA'],
  'UEFA Europa League': ['UEFA Europa League', 'Liga Europa da UEFA'],
  'UEFA Super Cup': ['UEFA Super Cup', 'Supertaça da UEFA'],
  'FIFA Club World Cup': ['FIFA Club World Cup', 'Mundial de Clubes da FIFA'],
  'Arab Club Champions Cup': ['Arab Club Champions Cup', 'Taça dos Campeões de Clubes Árabes'],
  'Football League Cup': ['Football League Cup', 'Taça da Liga Inglesa'],
  'Saudi Pro League': ['Saudi Pro League', 'Liga Saudita'],
  'Saudi Super Cup': ['Saudi Super Cup', 'Supertaça Saudita'],
};

const spanishCompetitions = {
  'UEFA Champions League qualifying': 'Clasificación a la Liga de Campeones de la UEFA',
  'UEFA Nations League': 'Liga de Naciones de la UEFA',
  'International friendly': 'Amistoso internacional',
  'FIFA Club World Cup': 'Mundial de Clubes de la FIFA',
  '2017 FIFA Confederations Cup': 'Copa Confederaciones de la FIFA 2017',
  'UEFA Super Cup': 'Supercopa de la UEFA',
  'Saudi Pro League': 'Liga saudí',
  'Saudi Super Cup': 'Supercopa saudí',
  "King's Cup": 'Copa del Rey saudí',
};

const countryCodes = {
  Andorra: 'AD', Argentina: 'AR', Armenia: 'AM', Azerbaijan: 'AZ', Belgium: 'BE', 'Bosnia and Herzegovina': 'BA',
  Cameroon: 'CM', Croatia: 'HR', Croacia: 'HR', Cyprus: 'CY', 'Czech Republic': 'CZ', Denmark: 'DK', Ecuador: 'EC',
  Egypt: 'EG', Estonia: 'EE', 'Faroe Islands': 'FO', Finland: 'FI', France: 'FR', Germany: 'DE', Ghana: 'GH', Greece: 'GR',
  Hungary: 'HU', Iceland: 'IS', Iran: 'IR', Israel: 'IL', Kazakhstan: 'KZ', Latvia: 'LV', Liechtenstein: 'LI',
  Lithuania: 'LT', Luxembourg: 'LU', Morocco: 'MA', Netherlands: 'NL', 'New Zealand': 'NZ', 'North Korea': 'KP',
  Panama: 'PA', Poland: 'PL', Qatar: 'QA', 'Republic of Ireland': 'IE', Russia: 'RU', 'Saudi Arabia': 'SA', Serbia: 'RS',
  Slovakia: 'SK', Spain: 'ES', Sweden: 'SE', Switzerland: 'CH', Ukraine: 'UA', Uzbekistan: 'UZ',
};
const countryExceptions = {
  'Northern Ireland': { es: 'Irlanda del Norte', pt: 'Irlanda do Norte' },
  Scotland: { es: 'Escocia', pt: 'Escócia' },
  Wales: { es: 'Gales', pt: 'País de Gales' },
};
const regionNames = Object.fromEntries(Object.entries(locales).map(([key, value]) =>
  [key, new Intl.DisplayNames(value.tag, { type: 'region' })]));

export function teamName(value, locale) {
  if (!value) return '';
  if (Object.hasOwn(countryExceptions, value)) return countryExceptions[value][locale] ?? value;
  if (Object.hasOwn(countryCodes, value)) return regionNames[language(locale)].of(countryCodes[value]);
  return value;
}

export function labelName(value, locale) {
  if (!value) return '';
  if (locale === 'es' && Object.hasOwn(spanishCompetitions, value)) return spanishCompetitions[value];
  if (locale !== 'es' && Object.hasOwn(labels, value)) return labels[value][order[language(locale)] - 1] ?? value;
  if (locale === 'es' || locale === 'pt') {
    const world = /^(\d{4}) FIFA World Cup( qualification)?$/.exec(value);
    if (world) return locale === 'es' ? `${world[2] ? 'Clasificación al Mundial' : 'Mundial'} ${world[1]}` :
      `${world[2] ? 'Qualificação para o Mundial' : 'Mundial'} ${world[1]}`;
    const euro = /^UEFA Euro (\d{4})( qualifying)?$/.exec(value);
    if (euro) return locale === 'es' ? `${euro[2] ? 'Clasificación para la Eurocopa' : 'Eurocopa'} ${euro[1]}` :
      `${euro[2] ? 'Qualificação para o Europeu' : 'Europeu'} ${euro[1]}`;
    const nations = /^(\d{4}) UEFA Nations League Finals$/.exec(value);
    if (nations) return locale === 'es' ? `Fase final de la Liga de Naciones ${nations[1]}` :
      `Fase final da Liga das Nações ${nations[1]}`;
  }
  return value;
}

export function eventCopy(value, locale) {
  if (!value) return '';
  const translated = labelName(value, locale);
  if (translated !== value || locale === 'es') return translated;
  const assist = /^Asistencia de (.+)$/.exec(value);
  if (assist) return message(locale, 'assistBy', { player: assist[1] });
  const goal = /^Gol de (.+)$/.exec(value);
  return goal ? message(locale, 'goalBy', { player: goal[1] }) : value;
}

export function goalCopy(goal, field, locale) {
  const value = goal[field] ?? '';
  if (!value || locale === 'es') return value;
  const assisted = field === 'description' && /^Gol de Cristiano Ronaldo con asistencia de (.+)\.$/.exec(value);
  return goal.translations?.[locale]?.[field] ??
    (assisted ? message(locale, 'providerGoal', { player: assisted[1] }) : value);
}
