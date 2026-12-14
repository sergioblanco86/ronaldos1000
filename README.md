# CR7 / 1000

Web en español, inglés y portugués para seguir los goles de Cristiano Ronaldo. El archivo y el gol 989 funcionan localmente sin una cuenta externa.

## Desarrollo local

Requiere Node.js 22.16 o posterior.

```sh
npm ci
npm start
```

Abre [localhost:3000](http://127.0.0.1:3000). Usa `/historial?gol=989` para abrir una ficha. `/#partido` lleva al marcador y la cronología del partido en el inicio. `/?demo=revision` coloca un partido de ejemplo en el primer viewport del Home y permite probar la confirmación de un gol sin cambiar los datos reales.

## Cloudflare Workers

La web pública corre en [ronaldos1000.com](https://ronaldos1000.com). `wrangler.toml` configura el Worker `cr7`, el dominio, los archivos públicos y el Durable Object que guarda el calendario y programa la siguiente consulta. La clave de API-Football se administra como secreto del Worker.

Para publicar cambios desde el perfil personal de Wrangler, ejecuta `npm run build:scene` y luego `npx wrangler deploy`. Consulta la [API de estado](https://ronaldos1000.com/api/status) y el [sitemap](https://ronaldos1000.com/sitemap.xml) en el dominio público.

## Portada e idiomas

[Túnel](http://127.0.0.1:3000/) ocupa la primera pantalla y muestra el marcador junto al contador si hay un partido en curso. Los enlaces de la portada se desplazan suavemente al partido y al resumen del historial. Las páginas usan transiciones visuales según la compatibilidad del navegador y respetan la preferencia de movimiento reducido.

El selector conserva la ruta, la ficha y los filtros al cambiar de idioma. Las direcciones `/?lang=en` y `/?lang=pt` permiten compartir la web en inglés y portugués. El idioma predeterminado es español.

`npm start` y `npm run dev` empaquetan la escena de Three.js antes de iniciar el servidor. Para recompilarla mientras el servidor está corriendo, usa `npm run build:scene`. El parallax reacciona al puntero y al desplazamiento. Hay un fondo estático para preferencias de movimiento reducido y navegadores sin WebGL 2.

## Origen de los datos

| Datos | Fuente y actualización |
| --- | --- |
| Goles 1–988 | [Revisión fija de Wikipedia](https://en.wikipedia.org/w/index.php?title=List_of_senior_career_goals_by_Cristiano_Ronaldo&oldid=1389683161). Los datos se adaptaron a JSON con [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). `npm run import:archive` reproduce la importación original. |
| Gol 989 | [365Scores](https://www.365scores.com/es/news/gol-cristiano-ronaldo-mira-su-tanto-989/) confirma el número y la asistencia. [Fixtured](https://fixtured.com/football/saudi-pro-league/al-nassr-vs-al-shabab-2026-12-12-76638942) registra el minuto 58. TNT Sports registra el 59. La ficha conserva el 1–1 al anotar, la discrepancia del minuto y el [2–1 final recogido por Sofascore](https://www.sofascore.com/football/match/al-shabab-al-nassr/atjsnLn). |
| Marcador y goleadores | [API-Football v3](https://www.api-football.com/documentation-v3). El servidor consulta el calendario por fecha, filtra los partidos oficiales de Al Nassr y Portugal y obtiene sus eventos por ID de partido. Revisa cada tres minutos durante un partido por defecto. La ficha del 12 de diciembre incluye el widget público de Sofascore para ese encuentro. |
| Minuto, remate y video de los goles 1–989 | `data/goal-enrichment.json` incorpora los minutos, tipos de remate y enlaces a los videos de sus respectivos publicadores, con referencias por gol al [índice de Messi vs Ronaldo](https://www.messivsronaldo.app/ronaldo-all-goals/) y a fuentes adicionales. Se cruzaron el número, equipo, rival y fecha y se comprobó con YouTube oEmbed que los 342 videos distintos devolvían metadatos. El archivo incluye 974 enlaces con punto de inicio. |
| Fichas editoriales y resultados | `data/goal-details.json` conserva las descripciones y fuentes de las fichas ampliadas. El cotejo de videos permitió corregir el resultado del [gol 26 contra Fulham](https://www.mufcinfo.com/manupag/match_data/match_sql.php?my_match_date=2005-03-19) y de los [goles 637 y 638 contra Getafe](https://datencenter.dfb.de/datencenter/la-liga/2017-2018/27-spieltag/real-madrid-fc-getafe-2257310). |
| Transmisión | Enlace a la guía oficial de la [Saudi Pro League](https://www.spl.com.sa/en/news/where-to-watch) o la [AFC](https://www.the-afc.com/en/club/afc_champions_league/where_to_watch.html), según la competición. Los videos históricos se cargan al pedir reproducción y tienen un enlace al original. |

## Activar el seguimiento automático

1. Crea una clave en el [panel de API-Football](https://dashboard.api-football.com/). El [plan gratuito](https://www.api-football.com/pricing) ofrece 100 solicitudes diarias y limita las búsquedas por temporada. La consulta por fecha e ID permite seguir los partidos que devuelve el proveedor con el plan gratuito.
2. Copia `.env.example` a `.env` y asigna tu clave a `API_FOOTBALL_KEY`. Reinicia el servidor.
3. Abre `/` y `/api/status`. Con `health: "connected"` el programa ha completado una consulta. El seguimiento depende de que el proveedor cubra el encuentro y publique sus eventos.

La clave permanece en el servidor. Para publicar los datos, revisa los [términos del proveedor](https://www.api-football.com/terms), que indican que su suscripción no concede por sí sola una licencia de publicación.

El proceso consulta aunque no haya visitantes. Busca partidos de hoy y mañana y guarda el último día cerrado en SQLite para retomar el calendario después de una interrupción. En un despliegue, conserva `runtime/` en un volumen persistente y ejecuta una instancia encargada de sincronizar. La web sirve el último dato disponible si el proveedor falla e indica el retraso.

## Criterio del contador

Goles sénior de clubes en competiciones oficiales y de la selección mayor, incluidos sus amistosos oficiales. Para nuevos goles se cotejan marcador, equipo, identificador del goleador y eventos del VAR. Se excluyen autogoles, penales fallados y lanzamientos de tandas. Los partidos terminados se revisan de nuevo para recoger correcciones. La ficha editorial del 989 se conserva si la API aún no ofrece ese encuentro, y se deduplica por partido y minuto cuando el proveedor la confirma. Una modificación del corte editorial se publica con su fuente.

`npm test` verifica el corte, la búsqueda y las reglas de conciliación.

Las fuentes Barlow Condensed, DM Sans e IBM Plex Mono se sirven localmente con sus licencias OFL en `public/assets/`.


## Arte de la portada

El retrato de [Ronaldo](public/assets/ronaldo-home.webp) se generó con la herramienta integrada ImageGen y se optimizó a WebP con transparencia para el Home.

<details>
<summary>Prompt del retrato</summary>

> Create a single photorealistic editorial sports cutout of recognizable Cristiano Ronaldo at age 41 to layer over a real website. True transparent alpha background, tightly isolated silhouette with no ground and no backdrop. Iconic intense, quietly determined expression, looking left and just above camera level; athletic body shown from mid-thigh to head, torso mostly front with slight three-quarter turn, shoulders relaxed, arms naturally down. In a clean plain deep charcoal green-black football match shirt, athletic fitted short sleeves, and black football shorts. No text, no jersey numbers, no emblems, no logos, no sponsors, no other people or objects. Use a punchy cinematic light from front-left, warm realistic skin, strong natural contrast, soft chartreuse green rim light on shoulders and hair, subtle grain and sharp face detail. Framing portrait 2:3, head entirely visible close to top, subject centrally placed with enough margin for shoulders and arms, body ending at bottom canvas edge. The artwork will be presented as generated editorial illustration, not a photo of a particular match.

</details>
