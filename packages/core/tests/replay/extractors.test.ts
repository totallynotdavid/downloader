import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { resolve } from "../../src/index.ts";
import { type Outcome, run_fixtures } from "../support/runner.ts";
import { install_replay } from "../support/transport.ts";

const results = new Map<string, Outcome>();
let uninstall: () => void;

beforeAll(async () => {
  uninstall = install_replay();
  for (const outcome of await run_fixtures())
    results.set(outcome.label, outcome);
});

afterAll(() => uninstall?.());

function fixture(label: string): Outcome {
  const outcome = results.get(label);
  expect(outcome, `no run output for ${label}`).toBeDefined();
  return outcome as Outcome;
}

describe("reddit", () => {
  test("video", () => {
    const { ok, result, error } = fixture("reddit/video");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "Harry_the_space_man",
            "likes": 67185,
            "platform": "reddit",
            "timestamp": 1719746599,
            "title": "The Chinese Tianlong-3 Rocket Accidentally Launched During A Engine Test",
          },
          "urls": [
            {
              "filename": "reddit-1drzauu.mp4",
              "type": "video",
              "url": "https://packaged-media.redd.it/z8nfr7ek1p9d1/pb/m2-res_1080p.mp4",
            },
          ],
        },
      }
    `);
  });

  test("gallery", () => {
    const { ok, result, error } = fixture("reddit/gallery");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "Wild-Department3737",
            "likes": 20121,
            "platform": "reddit",
            "timestamp": 1719787882,
            "title": "🐈‍⬛🥊🐈",
          },
          "urls": [
            {
              "filename": "reddit-7a8hge8cgs9d1.jpg",
              "type": "image",
              "url": "https://i.redd.it/7a8hge8cgs9d1.jpg",
            },
            {
              "filename": "reddit-y42eje8cgs9d1.jpg",
              "type": "image",
              "url": "https://i.redd.it/y42eje8cgs9d1.jpg",
            },
          ],
        },
      }
    `);
  });

  test("single_image", () => {
    const { ok, result, error } = fixture("reddit/single_image");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "kingpubcrisps",
            "likes": 881,
            "platform": "reddit",
            "timestamp": 1681912914,
            "title": "[Xperia 10 III w/ Sailfish w/ Arch] My mobile office.",
          },
          "urls": [
            {
              "filename": "reddit-3b59od9gkuua1.jpg",
              "type": "image",
              "url": "https://i.redd.it/3b59od9gkuua1.jpg",
            },
          ],
        },
      }
    `);
  });

  test("post_with_thumbnail", () => {
    const { ok, result, error } = fixture("reddit/post_with_thumbnail");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "poko951",
            "comments": 545,
            "description": 
      "1990.07.13 OA
      作詞 和嶋慎治／作曲 鈴木研一・和嶋慎治"
      ,
            "likes": 8430,
            "platform": "youtube",
            "thumbnail": "https://i.ytimg.com/vi/aCuiblLWCYQ/hqdefault.jpg",
            "timestamp": 1525077683,
            "title": "人間椅子(Ningen Isu) - りんごの泪 (1990)",
            "views": 892648,
          },
          "urls": [
            {
              "filename": "youtube-aCuiblLWCYQ-video.mp4",
              "type": "video",
              "url": "https://rr1---sn-a8a2x-aphe.googlevideo.com/videoplayback?itag=135&mime=video/mp4",
            },
            {
              "filename": "youtube-aCuiblLWCYQ-audio.m4a",
              "type": "audio",
              "url": "https://rr1---sn-a8a2x-aphe.googlevideo.com/videoplayback?itag=140&mime=audio/mp4",
            },
          ],
        },
      }
    `);
  });
});

describe("instagram", () => {
  test("video_reel", () => {
    const { ok, result, error } = fixture("instagram/video_reel");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "Referer": "https://www.instagram.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "uni_oficial",
            "comments": 2,
            "description": 
      "#Top5 | Descubre las noticias más destacadas de la semana 📰

      Una semana de reconocimientos, investigación, innovación y nuevos logros que siguen marcando nuestra comunidad UNI.

      💬 ¿Qué noticia sumarías a nuestro Top 5?

      #NoticiasUNI #ComunidadUNI #UNI"
      ,
            "likes": 289,
            "platform": "instagram",
            "thumbnail": "https://scontent.cdninstagram.com/v/t51.82787-15/833363157_18386606890228519_4672765839989317671_n.jpg",
            "timestamp": 1790967712,
            "title": 
      "#Top5 | Descubre las noticias más destacadas de la semana 📰

      Una semana de reconocimientos, investigación, innovación y nuevos logros que siguen marcando nuestra comunidad UNI.

      💬 ¿Qué noticia sumarías a nuestro Top 5?

      #NoticiasUNI #ComunidadUNI #UNI"
      ,
          },
          "urls": [
            {
              "filename": "instagram-DeAL9c0FNDL.mp4",
              "type": "video",
              "url": "https://instagram.flim28-2.fna.fbcdn.net/o1/v/t2/f2/m86/AQM39MC9ug7LJHb3kPbHPKk44hGZg2EkewiNy4xex6OXXAHh4sy_fh5ubEbmi9ziD7sL1ISNUtlPMXuL9KI30pp2ktM_5GSF9aJaNUo.mp4",
            },
          ],
        },
      }
    `);
  });

  test("carousel", () => {
    const { ok, result, error } = fixture("instagram/carousel");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "Referer": "https://www.instagram.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "uni_oficial",
            "comments": 4,
            "description": 
      "#OrgulloUNI | 🏆 Primer puesto para estudiantes UNI en IDEATECH

      Alexandra Peralta, de Ingeniería de Sistemas (FIIS), y Kevin Pinto, de Ingeniería de Telecomunicaciones (FIEE), lograron el primer puesto en la categoría Universidades de IDEATECH, iniciativa del Women in Technology Council desarrollada en el marco del Women in Technology Summit LATAM 2026.

      Junto a su equipo, presentaron HEROW, una propuesta que busca ayudar a jóvenes, especialmente mujeres, a reconocer sus talentos, explorar caminos profesionales y conectar sus habilidades con oportunidades reales.

      🥇 Este reconocimiento destaca el talento, la creatividad y la capacidad de nuestros estudiantes para llevar una propuesta desarrollada desde la UNI a un espacio internacional y competir junto a talento universitario de Latinoamérica.

      🙌 ¡Felicitaciones, Alexandra y Kevin! Este logro también es motivo de orgullo para nuestra comunidad UNI.

      #TalentoUNI #InnovaciónUNI #ComunidadUNI"
      ,
            "likes": 367,
            "platform": "instagram",
            "thumbnail": "https://scontent.cdninstagram.com/v/t39.30808-6/834392759_1445392894351881_5380248374502743913_n.jpg",
            "timestamp": 1790964017,
            "title": 
      "#OrgulloUNI | 🏆 Primer puesto para estudiantes UNI en IDEATECH

      Alexandra Peralta, de Ingeniería de Sistemas (FIIS), y Kevin Pinto, de Ingeniería de Telecomunicaciones (FIEE), lograron el primer puesto en la categoría Universidades de IDEATECH, iniciativa del Women in Technology Council desarrollada en el marco del Women in Technology Summit LATAM 2026.

      Junto a su equipo, presentaron HEROW, una propuesta que busca ayudar a jóvenes, especialmente mujeres, a reconocer sus talentos, explorar caminos profesionales y conectar sus habilidades con oportunidades reales.

      🥇 Este reconocimiento destaca el talento, la creatividad y la capacidad de nuestros estudiantes para llevar una propuesta desarrollada desde la UNI a un espacio internacional y competir junto a talento universitario de Latinoamérica.

      🙌 ¡Felicitaciones, Alexandra y Kevin! Este logro también es motivo de orgullo para nuestra comunidad UNI.

      #TalentoUNI #InnovaciónUNI #ComunidadUNI"
      ,
          },
          "urls": [
            {
              "filename": "instagram-DeAFAiLjZkk-1.jpg",
              "type": "image",
              "url": "https://instagram.flim28-2.fna.fbcdn.net/v/t39.30808-6/834392759_1445392894351881_5380248374502743913_n.jpg",
            },
            {
              "filename": "instagram-DeAFAiLjZkk-2.jpg",
              "type": "image",
              "url": "https://instagram.flim33-1.fna.fbcdn.net/v/t39.30808-6/825351630_1445392897685214_3718910234207002382_n.jpg",
            },
            {
              "filename": "instagram-DeAFAiLjZkk-3.jpg",
              "type": "image",
              "url": "https://instagram.flim28-2.fna.fbcdn.net/v/t39.30808-6/830575060_1445392901018547_4163533045875602641_n.jpg",
            },
          ],
        },
      }
    `);
  });

  test("collab_carousel", () => {
    const { ok, result, error } = fixture("instagram/collab_carousel");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "Referer": "https://www.instagram.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "ceculturaluni",
            "comments": 0,
            "description": 
      "🌿✨ ¡Así vivimos nuestro Paseo de Integración 2026! ✨🌿

      Un día para salir de la rutina, compartir, conocernos y, sobre todo, fortalecer los lazos que nos unen como Elencos Culturales de la UNI. 💛❤️

      El pasado domingo 27 de septiembre, nos reunimos para disfrutar de una jornada llena de alegría, juegos, dinámicas y mucha energía en el Club Campestre “Las Retamas”. 🏞️🎶

      Más que un paseo, fue una oportunidad para compartir nuevas experiencias y seguir construyendo una comunidad donde el arte y la cultura nos unen. 🤝✨

      Porque detrás de cada presentación hay personas, historias y una gran familia cultural. ❤️

      📸 Les compartimos la primera parte de las fotografías de este día.

      #CentroCulturalUNI #ElencosCulturalesUNI #PaseoDeIntegración2026 #CulturaUNI #SomosUNI MásArteMásCienciaMásCultura"
      ,
            "likes": 526,
            "platform": "instagram",
            "thumbnail": "https://scontent.cdninstagram.com/v/t51.82787-15/832777556_18379262587233172_1009159243376536849_n.jpg",
            "timestamp": 1791046802,
            "title": 
      "🌿✨ ¡Así vivimos nuestro Paseo de Integración 2026! ✨🌿

      Un día para salir de la rutina, compartir, conocernos y, sobre todo, fortalecer los lazos que nos unen como Elencos Culturales de la UNI. 💛❤️

      El pasado domingo 27 de septiembre, nos reunimos para disfrutar de una jornada llena de alegría, juegos, dinámicas y mucha energía en el Club Campestre “Las Retamas”. 🏞️🎶

      Más que un paseo, fue una oportunidad para compartir nuevas experiencias y seguir construyendo una comunidad donde el arte y la cultura nos unen. 🤝✨

      Porque detrás de cada presentación hay personas, historias y una gran familia cultural. ❤️

      📸 Les compartimos la primera parte de las fotografías de este día.

      #CentroCulturalUNI #ElencosCulturalesUNI #PaseoDeIntegración2026 #CulturaUNI #SomosUNI MásArteMásCienciaMásCultura"
      ,
          },
          "urls": [
            {
              "filename": "instagram-DeCi8E3nBjB-1.jpg",
              "type": "image",
              "url": "https://instagram.flim28-2.fna.fbcdn.net/v/t51.82787-15/832777556_18379262587233172_1009159243376536849_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-2.jpg",
              "type": "image",
              "url": "https://instagram.flim33-1.fna.fbcdn.net/v/t51.82787-15/830632347_18379262650233172_3820818906668777679_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-3.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/833297911_18379262596233172_1327140621872502417_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-4.jpg",
              "type": "image",
              "url": "https://instagram.flim28-2.fna.fbcdn.net/v/t51.82787-15/834767445_18379262611233172_7302181881187917535_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-5.jpg",
              "type": "image",
              "url": "https://instagram.flim33-1.fna.fbcdn.net/v/t51.82787-15/832633570_18379262620233172_5690795666516968701_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-6.jpg",
              "type": "image",
              "url": "https://instagram.flim33-1.fna.fbcdn.net/v/t51.82787-15/836458661_18379262662233172_7191462041139996748_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-7.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/831400024_18379262653233172_688618286960859846_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-8.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/836259715_18379262647233172_1731049767781302068_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-9.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/834084370_18379262674233172_5998292205963994606_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-10.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/831505046_18379262695233172_4738242881554022675_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-11.jpg",
              "type": "image",
              "url": "https://instagram.flim28-1.fna.fbcdn.net/v/t51.82787-15/831354619_18379262791233172_4751716854639116086_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-12.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/831324443_18379262806233172_818941982498523357_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-13.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/833573833_18379262821233172_9180134015479352674_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-14.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/835215952_18379262860233172_9037565020342757350_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-15.jpg",
              "type": "image",
              "url": "https://instagram.flim33-1.fna.fbcdn.net/v/t51.82787-15/834677950_18379262914233172_8846382717226594813_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-16.jpg",
              "type": "image",
              "url": "https://instagram.flim28-1.fna.fbcdn.net/v/t51.82787-15/833653751_18379262869233172_6489293744014297702_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-17.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/834500440_18379262866233172_3371692179776501279_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-18.jpg",
              "type": "image",
              "url": "https://instagram.flim28-1.fna.fbcdn.net/v/t51.82787-15/832633575_18379262896233172_8267755109675323364_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-19.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/836501163_18379262893233172_3255808160402662774_n.jpg",
            },
            {
              "filename": "instagram-DeCi8E3nBjB-20.jpg",
              "type": "image",
              "url": "https://instagram.flim38-1.fna.fbcdn.net/v/t51.82787-15/832777563_18379262899233172_7832092208778253249_n.jpg",
            },
          ],
        },
      }
    `);
  });

  test("single_image", () => {
    const { ok, result, error } = fixture("instagram/single_image");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "Referer": "https://www.instagram.com/",
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "gft.unmsm",
            "comments": 0,
            "description": 
      "¡Continuamos con la segunda charla de los Peruvian Theoretical Physics Seminars 2026-2 (Peruvian TPS 2026)!

      Título: Análisis de la interacción de CDM y energía oscura en modelos 𝜔CDM

      Speaker: Nelson Mechán (GRACCOC, Universidad Nacional de Trujillo, Perú)

      🗓️ Fecha: Miércoles 2 de Setiembre de 2026
      🗓️ Horario: 16:00 pm (Hora de Lima, Perú)
      📌 Ubicación (En línea): https://meet.google.com/nft-upct-ddv

      🔗 Más información de los Peruvian TPS 2026: https://sites.google.com/view/peruviantps2026/home

      Inscripciones al mailing list para asistir a los seminarios: https://forms.gle/TRYX74dVv9J9jtmPA

      ¡Comparte esta publicación y ayuda a difundir el conocimiento científico en nuestro país!"
      ,
            "likes": 15,
            "platform": "instagram",
            "thumbnail": "https://scontent.cdninstagram.com/v/t51.82787-15/785776041_17986239804102492_589192130445848825_n.webp",
            "timestamp": 1787694975,
            "title": 
      "¡Continuamos con la segunda charla de los Peruvian Theoretical Physics Seminars 2026-2 (Peruvian TPS 2026)!

      Título: Análisis de la interacción de CDM y energía oscura en modelos 𝜔CDM

      Speaker: Nelson Mechán (GRACCOC, Universidad Nacional de Trujillo, Perú)

      🗓️ Fecha: Miércoles 2 de Setiembre de 2026
      🗓️ Horario: 16:00 pm (Hora de Lima, Perú)
      📌 Ubicación (En línea): https://meet.google.com/nft-upct-ddv

      🔗 Más información de los Peruvian TPS 2026: https://sites.google.com/view/peruviantps2026/home

      Inscripciones al mailing list para asistir a los seminarios: https://forms.gle/TRYX74dVv9J9jtmPA

      ¡Comparte esta publicación y ayuda a difundir el conocimiento científico en nuestro país!"
      ,
          },
          "urls": [
            {
              "filename": "instagram-DcepzLhTqxC.jpg",
              "type": "image",
              "url": "https://instagram.flim28-2.fna.fbcdn.net/v/t51.82787-15/785776041_17986239804102492_589192130445848825_n.webp",
            },
          ],
        },
      }
    `);
  });
});

describe("twitter", () => {
  test("video", () => {
    const { ok, result, error } = fixture("twitter/video");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "Dave Mullins (@_DaveMullins)",
            "comments": 24,
            "likes": 4512,
            "platform": "twitter",
            "reposts": 388,
            "timestamp": 1558018711,
            "title": "Final animation on my Helen phone shots on #TheIncredibles. The cord was animated by hand... #nosim",
          },
          "urls": [
            {
              "filename": "twitter-1129038424130899969-1.mp4",
              "type": "video",
              "url": "https://video.twimg.com/ext_tw_video/1129038339946844160/pu/vid/640x480/Sn5ziraTJI8A8U3t.mp4",
            },
          ],
        },
      }
    `);
  });

  test("multi_image", () => {
    const { ok, result, error } = fixture("twitter/multi_image");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "kyle🇯🇲 (@toofarST)",
            "comments": 48,
            "likes": 1272,
            "platform": "twitter",
            "reposts": 79,
            "timestamp": 1763922866,
            "title": "this deserves way more flowers than it gets because that was so fucking awesome",
            "views": 904129,
          },
          "urls": [
            {
              "filename": "twitter-1992663043185275367-1.jpg",
              "type": "image",
              "url": "https://pbs.twimg.com/media/G6dcecnXcAAfCYi.jpg",
            },
            {
              "filename": "twitter-1992663043185275367-2.jpg",
              "type": "image",
              "url": "https://pbs.twimg.com/media/G6dcecmWwAA4rmu.jpg",
            },
            {
              "filename": "twitter-1992663043185275367-3.jpg",
              "type": "image",
              "url": "https://pbs.twimg.com/media/G6dcecnW4AAWCv1.jpg",
            },
            {
              "filename": "twitter-1992663043185275367-4.jpg",
              "type": "image",
              "url": "https://pbs.twimg.com/media/G6dcecmWEAEJLik.jpg",
            },
          ],
        },
      }
    `);
  });
});

describe("imgur", () => {
  test("single_image", () => {
    const { ok, result, error } = fixture("imgur/single_image");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "chazzsandiego",
            "platform": "imgur",
            "timestamp": 1720312896,
            "title": "Imgur Media",
          },
          "urls": [
            {
              "filename": "imgur-7q4TxW7.png",
              "type": "image",
              "url": "https://i.imgur.com/7q4TxW7.png",
            },
          ],
        },
      }
    `);
  });

  test("gallery_single_image", () => {
    const { ok, result, error } = fixture("imgur/gallery_single_image");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "chazzsandiego",
            "comments": 69,
            "likes": 744,
            "platform": "imgur",
            "timestamp": 1720312896,
            "title": "!",
            "views": 41340,
          },
          "urls": [
            {
              "filename": "imgur-7q4TxW7.png",
              "type": "image",
              "url": "https://i.imgur.com/7q4TxW7.png",
            },
          ],
        },
      }
    `);
  });

  test("gallery_single_video", () => {
    const { ok, result, error } = fixture("imgur/gallery_single_video");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "redghost999",
            "comments": 37,
            "likes": 1176,
            "platform": "imgur",
            "timestamp": 1720316693,
            "title": "The mouth movements…",
            "views": 47106,
          },
          "urls": [
            {
              "filename": "imgur-gQhZkkr.mp4",
              "type": "video",
              "url": "https://i.imgur.com/gQhZkkr.mp4",
            },
          ],
        },
      }
    `);
  });

  test("gallery_multi_image", () => {
    const { ok, result, error } = fixture("imgur/gallery_multi_image");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "SaCMaps",
            "comments": 0,
            "likes": 12,
            "platform": "imgur",
            "timestamp": 1744117394,
            "title": "The Art Gallery (ready to heist) - Free DnD / TTRPG maps",
            "views": 8293,
          },
          "urls": [
            {
              "filename": "imgur-8uaFtPB.jpg",
              "type": "image",
              "url": "https://i.imgur.com/8uaFtPB.jpg",
            },
            {
              "filename": "imgur-OYCfrIG.jpg",
              "type": "image",
              "url": "https://i.imgur.com/OYCfrIG.jpg",
            },
            {
              "filename": "imgur-36LpJKy.mp4",
              "type": "video",
              "url": "https://i.imgur.com/36LpJKy.mp4",
            },
            {
              "filename": "imgur-XYxqnOe.jpg",
              "type": "image",
              "url": "https://i.imgur.com/XYxqnOe.jpg",
            },
            {
              "filename": "imgur-n9YrRQo.jpg",
              "type": "image",
              "url": "https://i.imgur.com/n9YrRQo.jpg",
            },
            {
              "filename": "imgur-zkJezdc.jpg",
              "type": "image",
              "url": "https://i.imgur.com/zkJezdc.jpg",
            },
            {
              "filename": "imgur-YuKNe04.jpg",
              "type": "image",
              "url": "https://i.imgur.com/YuKNe04.jpg",
            },
            {
              "filename": "imgur-Y5MRgeq.jpg",
              "type": "image",
              "url": "https://i.imgur.com/Y5MRgeq.jpg",
            },
            {
              "filename": "imgur-AbSdcNi.jpg",
              "type": "image",
              "url": "https://i.imgur.com/AbSdcNi.jpg",
            },
            {
              "filename": "imgur-619pvcy.jpg",
              "type": "image",
              "url": "https://i.imgur.com/619pvcy.jpg",
            },
            {
              "filename": "imgur-SVlQf7y.jpg",
              "type": "image",
              "url": "https://i.imgur.com/SVlQf7y.jpg",
            },
            {
              "filename": "imgur-Ji4vSWl.jpg",
              "type": "image",
              "url": "https://i.imgur.com/Ji4vSWl.jpg",
            },
            {
              "filename": "imgur-NCyC1se.jpg",
              "type": "image",
              "url": "https://i.imgur.com/NCyC1se.jpg",
            },
            {
              "filename": "imgur-J4daS8B.jpg",
              "type": "image",
              "url": "https://i.imgur.com/J4daS8B.jpg",
            },
            {
              "filename": "imgur-ispYqGr.jpg",
              "type": "image",
              "url": "https://i.imgur.com/ispYqGr.jpg",
            },
            {
              "filename": "imgur-KajhHsY.jpg",
              "type": "image",
              "url": "https://i.imgur.com/KajhHsY.jpg",
            },
            {
              "filename": "imgur-QnWjveY.jpg",
              "type": "image",
              "url": "https://i.imgur.com/QnWjveY.jpg",
            },
            {
              "filename": "imgur-7LDDUoj.jpg",
              "type": "image",
              "url": "https://i.imgur.com/7LDDUoj.jpg",
            },
          ],
        },
      }
    `);
  });
});

describe("youtube", () => {
  test("video", () => {
    const { ok, result, error } = fixture("youtube/video");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "jawed",
            "comments": 10000000,
            "description": 
      "Microplastics are accumulating in human brains at an alarming rate
      https://www.youtube.com/watch?v=0PT5c1z3LL8

      “Nanoplastics and Human Health” with Matthew J Campen, PhD, MSPH
      https://www.youtube.com/watch?v=RRBN_4L09Mg

      00:00 Intro
      00:05 The cool thing
      00:17 End"
      ,
            "likes": 20163499,
            "platform": "youtube",
            "thumbnail": "https://i.ytimg.com/vi/jNQXAC9IVRw/hqdefault.jpg",
            "timestamp": 1114313512,
            "title": "Me at the zoo",
            "views": 450132207,
          },
          "urls": [
            {
              "filename": "youtube-jNQXAC9IVRw-video.mp4",
              "type": "video",
              "url": "https://rr1---sn-a8a2x-aphe.googlevideo.com/videoplayback?itag=133&mime=video/mp4",
            },
            {
              "filename": "youtube-jNQXAC9IVRw-audio.m4a",
              "type": "audio",
              "url": "https://rr1---sn-a8a2x-aphe.googlevideo.com/videoplayback?itag=140&mime=audio/mp4",
            },
          ],
        },
      }
    `);
  });

  test("video_short", () => {
    const { ok, result, error } = fixture("youtube/video_short");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "The Pragmatic Engineer",
            "comments": 0,
            "description": "From Martin Fowler, Chief Scientist at Thoughtworks. Full video: https://www.youtube.com/watch?v=CQmI4XKTa0U",
            "likes": 35,
            "platform": "youtube",
            "thumbnail": "https://i.ytimg.com/vi/9RrdDM_9Cqk/sddefault.jpg",
            "timestamp": 1764105004,
            "title": "How was the Thoughtworks Radar created?",
            "views": 2385,
          },
          "urls": [
            {
              "filename": "youtube-9RrdDM_9Cqk-video.mp4",
              "type": "video",
              "url": "https://rr3---sn-a8a2x-aphe.googlevideo.com/videoplayback?itag=137&mime=video/mp4",
            },
            {
              "filename": "youtube-9RrdDM_9Cqk-audio.m4a",
              "type": "audio",
              "url": "https://rr3---sn-a8a2x-aphe.googlevideo.com/videoplayback?itag=140&mime=audio/mp4",
            },
          ],
        },
      }
    `);
  });
});

describe("youtube URL forms", () => {
  test("a watch URL with v after another parameter resolves the video", async () => {
    const result = await resolve(
      "https://www.youtube.com/watch?feature=shared&v=jNQXAC9IVRw",
    );
    expect(result.urls[0]?.filename).toStartWith("youtube-jNQXAC9IVRw");
  });
});

describe("tiktok", () => {
  test("video", () => {
    const { ok, result, error } = fixture("tiktok/video");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "Referer": "https://www.tiktok.com/",
          },
          "meta": {
            "author": "STAYC",
            "comments": 1647,
            "likes": 107700,
            "platform": "tiktok",
            "shares": 1191,
            "timestamp": 1661508396,
            "title": "💖STAY IN CHICAGO💖 #STAYC #스테이씨 #STAYC_tiktok ",
            "views": 497400,
          },
          "urls": [
            {
              "filename": "tiktok-7136124191849417985.mp4",
              "type": "video",
              "url": "https://v16-webapp-prime.tiktok.com/video/tos/alisg/tos-alisg-pve-0037/c077a79f7e38417e9e264a7efc33b1ec/",
            },
          ],
        },
      }
    `);
  });

  test("carousel", () => {
    const { ok, result, error } = fixture("tiktok/carousel");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "Referer": "https://www.tiktok.com/",
          },
          "meta": {
            "author": "리아 ⊹",
            "comments": 1,
            "likes": 60,
            "platform": "tiktok",
            "shares": 0,
            "timestamp": 1730311295,
            "title": "cttro ⊹ || #fyp #fypage #fypシ゚ #foryou #viral #blowthisup #actives? #dontletthisflop #famous #unflopme #makemefamous #xyzbca #xuhuong #watchthisyall #fyppppppppppppppppppppppp #kpop #cttro #hair #haistyle #hairstyleideas #cutebun #yunjin #yunjinism ",
            "views": 465,
          },
          "urls": [
            {
              "filename": "tiktok-7431630383940193569-1.jpg",
              "type": "image",
              "url": "https://p16-common-sign.tiktokcdn.com/tos-maliva-i-photomode-us/add1b8f6d5e9446fbe46e9e8844ff217~tplv-photomode-image.jpeg",
            },
            {
              "filename": "tiktok-7431630383940193569-2.jpg",
              "type": "image",
              "url": "https://p16-common-sign.tiktokcdn.com/tos-maliva-i-photomode-us/956a9da1a06047698c4e5aaab6f789d5~tplv-photomode-image.jpeg",
            },
            {
              "filename": "tiktok-7431630383940193569-audio.mp3",
              "type": "audio",
              "url": "https://v77.tiktokcdn.com/4826eef1e99a1c0f10a99adbc26f7d0e/6b13c1b0/video/tos/no1a/tos-no1a-v-2370c710-no/oAioBAQyxBCEh0KAiwtYCEFAnVLfEZPAKzsoEB/",
            },
          ],
        },
      }
    `);
  });

  test("share_link", () => {
    const { ok, result, error } = fixture("tiktok/share_link");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "Referer": "https://www.tiktok.com/",
          },
          "meta": {
            "author": "JaviZone",
            "comments": 1089,
            "likes": 12600,
            "platform": "tiktok",
            "shares": 3446,
            "timestamp": 1796305615,
            "title": "Lo de Melilla y el crecimiento del PSOE se explica fácil.  El 17% de la población cobra el IMV, el triple que en cualquier ciudad de España  Muchos son marroquís que van a dormir a la ciudad y trabajan de funcionarios en Marruecos 🇲🇦  Las autoridades marroquíes contribuyeron al paso de la frontera el día de las elecciones ",
            "views": 209200,
          },
          "urls": [
            {
              "filename": "tiktok-7715073843878006038.mp4",
              "type": "video",
              "url": "https://v16-webapp-prime.tiktok.com/video/tos/no1a/tos-no1a-ve-0068c001-no/oUQD8iNfI1ipkyClADBRvkiLsuFiwAxIHOcDEC/",
            },
          ],
        },
      }
    `);
  });

  test("expired_link", () => {
    const { ok, result, error } = fixture("tiktok/expired_link");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": {
          "message": "The TikTok link leads to no post. It may have expired.",
          "name": "NetworkError",
        },
        "ok": false,
        "result": undefined,
      }
    `);
  });
});

describe("pinterest", () => {
  test("single_image", () => {
    const { ok, result, error } = fixture("pinterest/single_image");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "jay",
            "platform": "pinterest",
            "title": "Winter Walks",
          },
          "urls": [
            {
              "filename": "pinterest-805651820858880488.jpg",
              "type": "image",
              "url": "https://i.pinimg.com/originals/12/8c/9b/128c9b2e3f543c1a836daccc28a5b267.jpg",
            },
          ],
        },
      }
    `);
  });

  test("video", () => {
    const { ok, result, error } = fixture("pinterest/video");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {},
          "meta": {
            "author": "jay",
            "platform": "pinterest",
            "title": "100 painted eyes challenge #artchallenge",
          },
          "urls": [
            {
              "filename": "pinterest-805651820863629473.mp4",
              "type": "video",
              "url": "https://v1.pinimg.com/videos/mc/720p/19/1c/59/191c591c08fc8038c096130939bec04c.mp4",
            },
          ],
        },
      }
    `);
  });
});

describe("facebook", () => {
  test("video", () => {
    const { ok, result, error } = fixture("facebook/video");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "Universidad Nacional Mayor de San Marcos",
            "platform": "facebook",
            "title": "Facebook Video",
          },
          "urls": [
            {
              "filename": "fb-2126724314377208.mp4",
              "type": "video",
              "url": "https://video-lim1-1.xx.fbcdn.net/o1/v/t2/f2/m266/AQPwRIzE9ac_ldzG6GUXn2xHn-Qtpco_hhxkkoAQPhJySRya6-jZnUxc-jl4u_BHA42ZxtQ4WasqSwgAJ4x7-eNSJJl2zF0Q0cg.mp4",
            },
          ],
        },
      }
    `);
  });

  test("carousel", () => {
    const { ok, result, error } = fixture("facebook/carousel");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "Universidad Nacional Mayor de San Marcos",
            "description": 
      "🌎🤝 ¡San Marcos fortalece la cooperación internacional con miras a APEC 2034!

      🏛️ La rectora Jeri Ramón Ruffner inauguró la jornada de la Cátedra APEC Ciudadano, que reunió a Mauricio Torres Córdova, encargado de negocios de la Embajada de México; Alfonso Velásquez Tuesta, exministro de la Producción; Enrique Cornejo Ramírez, director académico de la cátedra; y Gustavo Chao-Jui Lu, representante de la Oficina Económica y Cultural de Taipéi en el Perú.

      💡 El encuentro abordó las oportunidades de integración económica, innovación tecnológica y desarrollo productivo entre América Latina y Asia-Pacífico, y culminó con el estreno en el Perú del documental La odisea del chip.

      Lee la nota completa aquí 👇 
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/san-marcos-fortalece-la-cooperacion-internacional-a-traves-de-la-catedra-apec-ciudadano-con-miras-al-2034

      Fotos: Kenni Romero"
      ,
            "platform": "facebook",
            "timestamp": 1796313968,
            "title": 
      "🌎🤝 ¡San Marcos fortalece la cooperación internacional con miras a APEC 2034!

      🏛️ La rectora Jeri Ramón Ruffner inauguró la jornada de la Cátedra APEC Ciudadano, que reunió a Mauricio Torres Córdova, encargado de negocios de la Embajada de México; Alfonso Velásquez Tuesta, exministro de la Producción; Enrique Cornejo Ramírez, director académico de la cátedra; y Gustavo Chao-Jui Lu, representante de la Oficina Económica y Cultural de Taipéi en el Perú.

      💡 El encuentro abordó las oportunidades de integración económica, innovación tecnológica y desarrollo productivo entre América Latina y Asia-Pacífico, y culminó con el estreno en el Perú del documental La odisea del chip.

      Lee la nota completa aquí 👇 
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/san-marcos-fortalece-la-cooperacion-internacional-a-traves-de-la-catedra-apec-ciudadano-con-miras-al-2034

      Fotos: Kenni Romero"
      ,
          },
          "urls": [
            {
              "filename": "fb-1582270890604294.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/934144347_1868384517947074_4186009799923375977_n.png",
            },
            {
              "filename": "fb-1582270940604289.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/933500924_2060532121327376_1370183096943053357_n.png",
            },
            {
              "filename": "fb-1582270987270951.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/930127139_2973405736369304_5162984096197592571_n.png",
            },
            {
              "filename": "fb-1582271053937611.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/933166312_942615378818042_8432550788490541743_n.png",
            },
            {
              "filename": "fb-1582271107270939.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/932091811_1146829444983624_4138939036210590957_n.png",
            },
            {
              "filename": "fb-1582271143937602.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/932494740_2221421988782676_4154022038856696462_n.png",
            },
            {
              "filename": "fb-1582271253937591.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/932620176_1190032583597585_8513899697235329091_n.png",
            },
            {
              "filename": "fb-1582271307270919.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/932960969_2432565210887844_2741350724844489221_n.png",
            },
            {
              "filename": "fb-1582271353937581.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/933412721_2385463012256230_5179980130283419597_n.png",
            },
            {
              "filename": "fb-1582294730601910.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/932219818_2337624223472587_4314671523081806891_n.png",
            },
          ],
        },
      }
    `);
  });

  test("photo_post", () => {
    const { ok, result, error } = fixture("facebook/photo_post");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "Universidad Nacional Mayor de San Marcos",
            "description": 
      "🚨 ¡No te confíes cuando baje la fiebre! ⚠️🌡️

      Es importante que te mantengas alerta y no te automediques. 👀 Revisa en la imagen los signos de alarma del dengue y, si presentas alguno, acude de inmediato al establecimiento de salud más cercano. 🏥

      #PerúResponde"
      ,
            "platform": "facebook",
            "timestamp": 1796357372,
            "title": 
      "🚨 ¡No te confíes cuando baje la fiebre! ⚠️🌡️

      Es importante que te mantengas alerta y no te automediques. 👀 Revisa en la imagen los signos de alarma del dengue y, si presentas alguno, acude de inmediato al establecimiento de salud más cercano. 🏥

      #PerúResponde"
      ,
          },
          "urls": [
            {
              "filename": "fb-1582792817218768.jpg",
              "type": "image",
              "url": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.99422-6/931334519_1531322452383047_4436750200506229876_n.png",
            },
          ],
        },
      }
    `);
  });

  test("video_post", () => {
    const { ok, result, error } = fixture("facebook/video_post");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": undefined,
        "ok": true,
        "result": {
          "headers": {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          },
          "meta": {
            "author": "Universidad Nacional Mayor de San Marcos",
            "platform": "facebook",
            "title": "Facebook Video",
          },
          "urls": [
            {
              "filename": "fb-1690101235797923.mp4",
              "type": "video",
              "url": "https://video-lim1-1.xx.fbcdn.net/o1/v/t2/f2/m367/AQMLmzLvGWmdSylOFjWUXFfC4DQmv7tSwHzpXd_rmJz85lR5Ab2g2WNyRvjG8-iW-Cncsr-sf7BSZ5XVGWoOmaBRe56AZeUYH3HgnKeeQg.mp4",
            },
          ],
        },
      }
    `);
  });

  test("missing_post", () => {
    const { ok, result, error } = fixture("facebook/missing_post");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": {
          "message": "The Facebook post was deleted or is not public",
          "name": "NetworkError",
        },
        "ok": false,
        "result": undefined,
      }
    `);
  });

  test("share_link", () => {
    const { ok, result, error } = fixture("facebook/share_link");
    expect({ ok, result, error }).toMatchInlineSnapshot(`
      {
        "error": {
          "message": "Facebook shows this link only to signed-in users. Open it in a browser and pass the address it lands on.",
          "name": "NetworkError",
        },
        "ok": false,
        "result": undefined,
      }
    `);
  });
});
