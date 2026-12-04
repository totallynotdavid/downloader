// Failure modes cannot be summoned on demand from a live host, so those tests
// answer fetch with the response shapes Facebook sends.

import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  test,
} from "bun:test";
import {
  listFacebookPosts,
  NetworkError,
  ParseError,
  resolve,
} from "../../src/index.ts";
import { route } from "../../src/router.ts";
import { type ListingOutcome, run_listings } from "../support/runner.ts";
import { install_replay, net_log } from "../support/transport.ts";

const listings = new Map<string, ListingOutcome>();
let uninstall: () => void;

beforeAll(async () => {
  uninstall = install_replay();
  for (const outcome of await run_listings("facebook"))
    listings.set(outcome.label, outcome);
});

afterAll(() => uninstall?.());

describe("account listing", () => {
  test("page snapshot", () => {
    const outcome = listings.get("facebook/page");
    expect(outcome?.error).toBeUndefined();
    const { ok, pages, more } = outcome as Required<ListingOutcome>;
    expect({ ok, pages, more }).toMatchInlineSnapshot(`
      {
        "more": true,
        "ok": true,
        "pages": [
          [
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🚨 ¡No te confíes cuando baje la fiebre! ⚠️🌡️

      Es importante que te mantengas alerta y no te automediques. 👀 Revisa en la imagen los signos de alarma del dengue y, si presentas alguno, acude de inmediato al establecimiento de salud más cercano. 🏥

      #PerúResponde"
      ,
              "shortcode": "1582792830552100",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/933121039_1582776877220362_5543303914971923209_n.jpg",
              "timestamp": 1796357372,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582792817218768",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "⚖️🇵🇪 La Universidad Nacional Mayor de San Marcos saluda al Dr. Jorge Luis Mucha Palomino, destacado sanmarquino, por su elección como presidente de la Corte Superior de Justicia del Callao para el periodo 2027-2028.

      La Decana de América le augura una gestión exitosa, orientada al fortalecimiento de la justicia y al servicio de la ciudadanía. ¡Orgullo sanmarquino!"
      ,
              "shortcode": "1582787900552593",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/932564791_1582787873885929_3180068702984778328_n.jpg",
              "timestamp": 1796357013,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582787870552596",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "💧🌎 ¡San Marcos impulsa soluciones frente a los desafíos del agua en el Perú!

      🔬 Con la participación de especialistas nacionales e internacionales, la UNMSM clausuró la etapa teórica del II Congreso Peruano en Tratamiento de Agua.

      🏛️ La ceremonia contó con la participación de la rectora Jeri Ramón Ruffner, el decano de la Facultad de Química e Ingeniería Química, Neftalí Borja, el director de la Escuela Profesional de Ingeniería del Agua y Tecnologías de Tratamiento, Víctor Fernández Guzmán, y representantes de CITREA S.A.C., empresa coorganizadora del evento.

      🌊 Durante la jornada, la rectora destacó el potencial de la sede de Chilca para desarrollar investigaciones sobre la desalinización del agua de mar y su aprovechamiento en la agricultura.

      Fotos: Kenni Romero"
      ,
              "shortcode": "1582776160553767",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/933164438_1582775993887117_4710913884535941979_n.jpg",
              "timestamp": 1796356009,
              "type": "carousel",
              "url": "https://www.facebook.com/1551UNMSM/posts/pfbid02sXzHg14vtctwDkDxf8WNSG9okHVBrvWfWUMzugHZsaZhae7iVo3rh6hivLMscAGel",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "💡⚡ ¡San Marcos convierte ideas en soluciones!

      La FIEE realizó la Hackathon Smart City 2026, una jornada de innovación donde equipos desarrollaron propuestas tecnológicas para contribuir a ciudades más inteligentes y sostenibles. 🏙️🚀"
      ,
              "shortcode": "1582601433904573",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t51.71878-10/943521164_2821038044958734_4670788372915648089_n.jpg",
              "timestamp": 1796341036,
              "type": "video",
              "url": "https://www.facebook.com/watch/?v=1690101235797923",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🏛️🚧 ¡San Marcos recupera y mejora su entorno universitario!

      🤝 En coordinación con la Autoridad de Transporte Urbano  para Lima y Callao (ATU), nuestra universidad impulsa la recuperación de los espacios exteriores de la Ciudad Universitaria mediante el retiro y traslado de 150 bloques de concreto en la avenida Venezuela.

      🏗️ Esta intervención complementa los trabajos de mejoramiento de infraestructura ejecutados en el marco del convenio suscrito entre la UNMSM, el MTC y la ATU.

      ✅ Seguimos articulando esfuerzos para mejorar nuestra infraestructura y entorno universitario, en beneficio de la comunidad sanmarquina y los vecinos de la zona.

      Lee la nota completa aquí 👇 
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/san-marcos-y-atu-avanzan-en-la-recuperacion-del-entorno-universitario-y-la-modernizacion-de-su-infraestructura"
      ,
              "shortcode": "1582559647242085",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/937275707_1582559500575433_7103731188953228130_n.jpg",
              "timestamp": 1796336916,
              "type": "carousel",
              "url": "https://www.facebook.com/1551UNMSM/posts/pfbid02rNH4u7VZTmFB2hcSVAxKX8vEjuWvHb1hjb9fJXnvuLvyuavm2CpovTFQKb29a9K6l",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "⚖️🇵🇪 La Universidad Nacional Mayor de San Marcos felicita al Dr. Carlos Giovani Arias Lazarte, juez supremo, por su elección como presidente del Poder Judicial para el periodo 2027-2028.

      El destacado magistrado fue docente de nuestra Facultad de Derecho y Ciencia Política y es magíster en Derecho con mención en Derecho Civil y Comercial por nuestra casa de estudios.

      La Decana de América le augura una gestión exitosa al servicio de la justicia y del país."
      ,
              "shortcode": "1582476207250429",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/929095184_1582476187250431_5904365643802274354_n.jpg",
              "timestamp": 1796329203,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582476183917098",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🎓🤝 ¡San Marcos y Oyón fortalecen su compromiso con la educación superior!

      🏛️ La rectora de la Universidad Nacional Mayor de San Marcos (UNMSM), Dra. Jeri Ramón Ruffner, sostuvo una reunión de trabajo con el alcalde provincial de Oyón, Arístides Olivera Pérez; el presidente de la Comunidad Campesina de Oyón, Lino Meléndrez Ugarte; e integrantes de esta organización comunal.

      📚 Durante el encuentro, se abordaron temas relacionados con la continuidad de las actividades académicas, el fortalecimiento de la infraestructura universitaria y la posibilidad de ampliar la oferta académica en dicha provincia.

      📍 La Decana de América continúa articulando esfuerzos con las autoridades locales y comunales para promover la descentralización de la educación superior y brindar mayores oportunidades de formación profesional a los jóvenes de Oyón."
      ,
              "shortcode": "1582460853918631",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/933702794_1582460823918634_2311821923198405989_n.jpg",
              "timestamp": 1796327906,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582460820585301",
            },
            {
              "author": "CEPREUNMSM OFICIAL",
              "caption": 
      "¡INGRESA A SAN MARCOS SIN DAR EL EXAMEN DE ADMISIÓN!🔥

      Si terminas 5to de secundaria en el 2026 podrás competir por una vacante a través de nuestro Ciclo Extraordinario 2027📚

      📅 Inicio de clases: 4 de enero

      📲 Informes: 945 808 829 - 940 091 893 - 987 234 549 - 902 913 171"
      ,
              "shortcode": "1743287197811306",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t15.5256-10/941393247_1179428604626148_2668108514795930620_n.jpg",
              "timestamp": 1796326688,
              "type": "video",
              "url": "https://www.facebook.com/watch/?v=29064721796562737",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🚨 ¡Construyamos un San Marcos íntegro y transparente!

      Denuncia los presuntos actos de corrupción en tres simples pasos, de manera segura y confidencial, a través de la Plataforma Digital Única de Denuncias Ciudadanas.

      🔗 https://denuncias.servicios.gob.pe

      📩 Más información: integridad.rrhh@unmsm.edu.pe

      ¡La lucha contra la corrupción es compromiso de todos!"
      ,
              "shortcode": "1582411047256945",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/932397184_1582411013923615_5054623482243986534_n.jpg",
              "timestamp": 1796323925,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582411003923616",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🚨 ¡INICIOS CONFIRMADOS! 📊 ¡Potencia tu perfil profesional dominando Excel a tu ritmo! 🚀

      Si quieres destacar en tu trabajo o seguir aprendiendo, nuestra Especialización en Excel es para ti. ¡Tú decides el nivel (Básico, Intermedio o Avanzado) y avanzas a tu ritmo! 💻✨

      ✅ Clases en vivo (5 semanas) para aprender de forma práctica.
      🎓 Certificado a nombre de la UNMSM, el respaldo ideal para tu CV.

      ¡Inscríbete hoy y reserva tu cupo aquí! 👇

      📲 Escríbenos al WhatsApp directo: 942 364 111 (wa.me/51942364111)
      ✉️ Correo: cursoscerseu.fisi@unmsm.edu.pe
      🌐 Todos nuestros enlaces: linktr.ee/cerseusistemas"
      ,
              "shortcode": "1582344043930312",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/934328527_1582321420599241_6105255191907043033_n.jpg",
              "timestamp": 1796319002,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582344037263646",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🌎🤝 ¡San Marcos fortalece la cooperación internacional con miras a APEC 2034!

      🏛️ La rectora Jeri Ramón Ruffner inauguró la jornada de la Cátedra APEC Ciudadano, que reunió a Mauricio Torres Córdova, encargado de negocios de la Embajada de México; Alfonso Velásquez Tuesta, exministro de la Producción; Enrique Cornejo Ramírez, director académico de la cátedra; y Gustavo Chao-Jui Lu, representante de la Oficina Económica y Cultural de Taipéi en el Perú.

      💡 El encuentro abordó las oportunidades de integración económica, innovación tecnológica y desarrollo productivo entre América Latina y Asia-Pacífico, y culminó con el estreno en el Perú del documental La odisea del chip.

      Lee la nota completa aquí 👇 
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/san-marcos-fortalece-la-cooperacion-internacional-a-traves-de-la-catedra-apec-ciudadano-con-miras-al-2034

      Fotos: Kenni Romero"
      ,
              "shortcode": "1582271390604244",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/937511973_1582270893937627_7264357385959470834_n.jpg",
              "timestamp": 1796313968,
              "type": "carousel",
              "url": "https://www.facebook.com/1551UNMSM/posts/pfbid0xqk4T7AtdZdcg9ekS9N2s1LCQpNzHwy1qjTuzdbtHZs7cS2FxwgcssivEvTAkJMcl",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": "🩺❤️ En el Día Internacional del Médico, la Universidad Nacional Mayor de San Marcos saluda a los profesionales de la medicina, especialmente a nuestros médicos sanmarquinos, quienes con vocación, excelencia y compromiso trabajan al servicio de la vida y la salud.",
              "shortcode": "1582266123938104",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/931335035_1582266073938109_96187155737718310_n.jpg",
              "timestamp": 1796313643,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582266070604776",
            },
          ],
          [
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🎶 ¡Cuando las voces se unen, la música se convierte en emoción! 🎼

      El Centro Cultural de San Marcos te invita al XI Festival de Coros “Pentagrama Universitario Sanmarquino”, dos jornadas dedicadas a celebrar la música coral, el talento vocal y la riqueza de las expresiones artísticas universitarias.

      El histórico Salón General de la Casona de San Marcos reunirá a destacadas agrupaciones corales de diversas instituciones, junto al Coro Universitario de San Marcos (CUSM), elenco que celebra 72 años de trayectoria artística y que constituye el más antiguo del Perú en su género.

      📅 Fechas: 3 y 4 de diciembre
      🕓 Hora: 6 p. m.
      📍 Lugar: Salón General – Centro Cultural de San Marcos
      Av. Nicolás de Piérola 1222, frente al Parque Universitario.

      ¡Te esperamos para vivir dos días de emoción, talento y armonía! 🎵"
      ,
              "shortcode": "1582166953948021",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/933099539_1582146240616759_8675899777970096063_n.jpg",
              "timestamp": 1796306730,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582166913948025",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🚨 ¡INICIOS CONFIRMADOS! 📊 ¡Potencia tu perfil profesional dominando Excel a tu ritmo! 🚀

      Si quieres destacar en tu trabajo o seguir aprendiendo, nuestra Especialización en Excel es para ti. ¡Tú decides el nivel (Básico, Intermedio o Avanzado) y avanzas a tu ritmo! 💻✨

      ✅ Clases en vivo (5 semanas) para aprender de forma práctica.
      🎓 Certificado a nombre de la UNMSM, el respaldo ideal para tu CV.

      ¡Inscríbete hoy y reserva tu cupo aquí! 👇

      📲 Escríbenos al WhatsApp directo: 942 364 111 (wa.me/51942364111)
      ✉️ Correo: cursoscerseu.fisi@unmsm.edu.pe
      🌐 Todos nuestros enlaces: linktr.ee/cerseusistemas"
      ,
              "shortcode": "1582143410617042",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/932494789_1582143390617044_7921895374553124329_n.jpg",
              "timestamp": 1796305124,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1582143383950378",
            },
            {
              "author": "RTV San Marcos",
              "caption": 
      "#UNMSM #INFORME: NAVIDAD Y MARKETING: ¡CUIDADO CON LAS COMPRAS COMPULSIVAS!🎄🎅 ¡Que la emoción navideña no termine vaciando tu billetera! Las ofertas, los descuentos y las promociones pueden llevarnos a realizar compras impulsivas. ¿Estamos comprando lo que necesitamos o simplemente lo que nos ofrecen? ✨🎁

      En este episodio de #FueraDeClase, el Dr. Víctor Hugo Fernández Bedoya nos explica cómo funciona el marketing navideño y qué debemos tener en cuenta para cuidar nuestra economía. ✍️"
      ,
              "shortcode": "1649547513875387",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t15.5256-10/907817955_1505333061460502_2083875533426542525_n.jpg",
              "timestamp": 1796301411,
              "type": "video",
              "url": "https://www.facebook.com/watch/?v=984482381031152",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🎉🩺 ¡Tecnología Médica de San Marcos celebra 60 años formando profesionales al servicio de la salud! 

      🏛️ La Escuela Profesional de Tecnología Médica de la UNMSM celebró sus bodas de diamante con una ceremonia que contó con la participación de su directora, Dra. Carmen Cecilia Muñoz Barabino; el vicedecano académico de la Facultad de Medicina, Dr. Rolando Vásquez Alva; el decano nacional del Colegio de Tecnólogos Médicos del Perú, Mg. Waynner Sánchez García, así como docentes, egresados y estudiantes.

      🏅 Durante la jornada se reconoció la trayectoria de sus docentes y el destacado desempeño académico de sus estudiantes, reafirmando el compromiso de la Decana de América con la formación de profesionales al servicio de la salud del país.

      💎 ¡Felices 60 años, Tecnología Médica!

      Lee la nota completa aquí:
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/tecnologia-medica-de-san-marcos-celebra-60-anos-formando-profesionales-al-servicio-de-la-salud"
      ,
              "shortcode": "1581554907342559",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/929418923_1581524150678968_9130564804047433512_n.jpg",
              "timestamp": 1796256902,
              "type": "carousel",
              "url": "https://www.facebook.com/1551UNMSM/posts/pfbid02dvQ6ZUhGwWfRXBM13wKVWwzPHMHPmW72B7S6g8eFr31EyXijyEDqy7DxAEoQrM6dl",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🌱🔬 ¡Ciencia e innovación sanmarquina al servicio del ambiente!

      💡 Investigadores  de la UNMSM desarrollan BIOCAPTURA, un biopanel vegetal inteligente que combina plantas, sensores y tecnología para la captura y monitoreo de dióxido de carbono (CO₂) en espacios urbanos.

      🏙️ El proyecto contempla su implementación piloto en el entorno de la Ciudad Universitaria, con potencial de aplicación en colegios, universidades y otros espacios de alta circulación.

      🌎 Con esta iniciativa, la Decana de América impulsa la investigación científica y el desarrollo de soluciones sostenibles frente a los desafíos ambientales.

      Lee la nota completa aquí:
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/san-marcos-desarrolla-biopanel-vegetal-inteligente-para-la-captura-de-co-en-espacios-urbanos"
      ,
              "shortcode": "1581534994011217",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/932328806_1581516374013079_8053166789914693005_n.jpg",
              "timestamp": 1796255102,
              "type": "carousel",
              "url": "https://www.facebook.com/1551UNMSM/posts/pfbid02mKp7kNK7HeYsAwUJbtx6ULbQYFyKWwKBNgbc5Q5HTh7oh4MxKJ9KXVgXSSq4Shwbl",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🎉📊 ¡Ciencias Contables suma 42 años de historia y un nuevo proyecto de futuro!

      La rectora de San Marcos, Dra. Jeri Ramón Ruffner, anunció la construcción de un nuevo pabellón para la facultad, impulsando mejores espacios para la formación de sus estudiantes.

      🏗️ ¡Seguimos construyendo oportunidades!"
      ,
              "shortcode": "1581533417344708",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t51.71878-10/942253751_4717319061860336_8961680054443162615_n.jpg",
              "timestamp": 1796254956,
              "type": "video",
              "url": "https://www.facebook.com/watch/?v=991460956936594",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🏛️🕊️ ¡San Marcos, unido en la fe y la esperanza!

      🙏 La rectora de la UNMSM, Dra. Jeri Gloria Ramón Ruffner de Vega, acompañada del vicerrector académico de Pregrado y de Investigación y Posgrado, Dr. Carlos Francisco Cabrera Carranza, decanos y autoridades sanmarquinas, presidió la ceremonia de develación y bendición del busto del papa León XIV en  el Centro Cultural de San Marcos 

      🎶❤️ En un emotivo encuentro, la comunidad sanmarquina rindió homenaje al Santo Padre con la interpretación del himno «León, hermano del camino», a cargo del Coro Universitario de San Marcos, reafirmando los valores de fraternidad, solidaridad y esperanza.

      Lee la nota completa aquí:
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/san-marcos-devela-busto-del-papa-leon-xiv-en-un-homenaje-que-une-la-fe-la-historia-y-la-esperanza

      Fotos: Kenni Romero"
      ,
              "shortcode": "1581507737347276",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/929418905_1581506434014073_3176621834798861700_n.jpg",
              "timestamp": 1796252544,
              "type": "carousel",
              "url": "https://www.facebook.com/1551UNMSM/posts/pfbid0tcEqLkAdVeNymC9oRLor82b16XbQxnZZUBYk9keexwhKsbFa7srB3bdK8wwnopzSl",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🔴#ENVIVO #UNMSM Conferencia: América Latina y Asia-Pacífico en el marco de APEC

      🎓¡Un espacio de análisis internacional sobre integración, comercio y cooperación global! 🌏🇵🇪

      Sigue en vivo la transmisión de la conferencia “América Latina y Asia-Pacífico: desafíos y oportunidades de cooperación en el marco de APEC”, organizada por el Instituto Raúl Porras Barrenechea (IRPB) de la Universidad Nacional Mayor de San Marcos.

      🔴 ¡Conéctate a nuestra transmisión en vivo y acompaña este importante encuentro internacional!"
      ,
              "shortcode": "1160801076640045",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t15.5256-10/902793153_2192463384980955_52641067851507278_n.jpg",
              "timestamp": 1796247593,
              "type": "video",
              "url": "https://www.facebook.com/watch/?v=1160801076640045",
            },
            {
              "author": "RTV San Marcos",
              "caption": 
      "🏗️¡18 mil m² para seguir transformando la educación superior! 🤩✨ San Marcos apuesta por el crecimiento de cinco facultades con nuevos terrenos destinados a infraestructura académica, laboratorios especializados y espacios de investigación. 

      🎓 ¡Más oportunidades para las próximas generaciones de profesionales!"
      ,
              "shortcode": "1653941133436025",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t15.5256-10/906047760_1342235624641630_7304991155112885363_n.jpg",
              "timestamp": 1796243009,
              "type": "video",
              "url": "https://www.facebook.com/watch/?v=1188981083570857",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": "🎉🏛️ La Universidad Nacional Mayor de San Marcos, a través de la rectora, Dra. Jeri Ramón Ruffner, expresa sus felicitaciones a la rectora y vicerrectoras de la Universidad Nacional Amazónica de Madre de Dios (UNAMAD) por el inicio de su gestión 2026–2031, deseándoles éxitos y destacando el liderazgo femenino en la educación superior pública del país.",
              "shortcode": "1581406367357413",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/933703372_1581405977357452_1566306540642080372_n.jpg",
              "timestamp": 1796242941,
              "type": "image",
              "url": "https://www.facebook.com/photo/?fbid=1581405974024119",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🏛️💡 ¡Talento sanmarquino para combatir la corrupción!

      🏆 Los estudiantes Ariana Porras Chipana y Martín Díaz Mautino obtuvieron el tercer puesto en el Policy Tank 2026, concurso de innovación en políticas públicas impulsado por San Marcos, con una propuesta que busca fortalecer la ética y la integridad en la función pública desde la formación universitaria.

      🤝 En enero de 2027, los equipos ganadores participarán en una mesa de trabajo con representantes del Parlamento para impulsar la implementación de sus propuestas.

      🎓 La Decana de América promueve el talento juvenil y la innovación para contribuir a una gestión pública más transparente, íntegra y eficiente.

      🔗 Conoce más en nuestra nota:
      https://www.unmsm.edu.pe/noticias-y-eventos/noticias/noticia-detalle/sanmarquinos-proponen-combatir-la-corrupcion-desde-las-universidades-y-destacan-en-el-policy-tank-2026"
      ,
              "shortcode": "1581377110693672",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t39.30808-6/929695506_1581351627362887_2211599826718942379_n.jpg",
              "timestamp": 1796240495,
              "type": "carousel",
              "url": "https://www.facebook.com/1551UNMSM/posts/pfbid03CM6M6mmNvsD5RvoGdHYvF5mVfvdhB3mWMDmrQJpRnCE8W6fJ89732mmDV6iR6cZl",
            },
            {
              "author": "Universidad Nacional Mayor de San Marcos",
              "caption": 
      "🏆 ¡Lo logramos! 💙🔥 La selección femenina de vóley de San Marcos se consagró en el Torneo Clausura de la Liga de Ascenso de la FEDUP, y consiguió el ansiado regreso a la máxima categoría. 

      💪🏐 Este logro es resultado del talento, la disciplina, la perseverancia y el trabajo en equipo de nuestras deportistas, que dejaron todo en cada punto para representar con orgullo a la Decana de América."
      ,
              "shortcode": "1581114407386609",
              "thumbnail": "https://scontent-lim1-1.xx.fbcdn.net/v/t51.71878-10/941831566_2392965748209771_9198169592519785411_n.jpg",
              "timestamp": 1796221667,
              "type": "video",
              "url": "https://www.facebook.com/watch/?v=1389910726407946",
            },
          ],
        ],
      }
    `);
  });

  test("an account URL lists the same timeline", async () => {
    const page = await listFacebookPosts(
      "https://www.facebook.com/1551UNMSM/videos",
    );
    const first = listings.get("facebook/page")?.pages?.[0];
    expect(page.posts.map((post) => post.shortcode)).toEqual(
      first?.map((post) => post.shortcode) ?? [],
    );
  });

  test("rejects a malformed account and cursor before a request", async () => {
    const before = net_log.length;
    await expect(listFacebookPosts("not a page")).rejects.toThrow(ParseError);
    await expect(
      listFacebookPosts("1551UNMSM", { cursor: "garbage" }),
    ).rejects.toThrow(ParseError);
    expect(net_log.length).toBe(before);
  });
});

describe("hosts", () => {
  test.each([
    "https://m.facebook.com/1551UNMSM/posts/1582776160553767",
    "https://web.facebook.com/1551UNMSM/videos/2126724314377208",
    "https://fb.watch/abc123/",
    "https://fb.com/1551UNMSM/posts/1582776160553767",
  ])("%s routes to the Facebook extractor", (url) => {
    expect(route(url)).toBe(route("https://www.facebook.com/"));
  });
});

function respond(body: string, init?: ResponseInit) {
  globalThis.fetch = (async () =>
    new Response(body, init)) as unknown as typeof fetch;
}

const account = () => listFacebookPosts("1551UNMSM");
const post = () =>
  resolve("https://www.facebook.com/1551UNMSM/posts/1582792830552100");

type Failure = {
  name: string;
  body: string;
  call: () => Promise<unknown>;
  error: abstract new (...args: never[]) => Error;
  status?: number;
};

const LOGIN_PAGE = '<form id="login_form" action="/login/"></form>';

const FAILURES: Failure[] = [
  {
    name: "a login page for a post",
    body: LOGIN_PAGE,
    call: post,
    error: NetworkError,
    status: 401,
  },
  {
    name: "a removed post",
    body: `<script>{"title":"This content isn't available right now"}</script>`,
    call: post,
    error: NetworkError,
    status: 404,
  },
  {
    name: "a page with no media",
    body: "<html></html>",
    call: post,
    error: ParseError,
  },
  {
    name: "a login page for an account",
    body: LOGIN_PAGE,
    call: account,
    error: NetworkError,
    status: 401,
  },
  {
    name: "an unknown account",
    body: '<script>{"userID":"0"}</script>',
    call: account,
    error: NetworkError,
    status: 404,
  },
];

describe("failures are typed errors", () => {
  let installed: typeof fetch;
  beforeEach(() => {
    installed = globalThis.fetch;
  });
  afterEach(() => {
    globalThis.fetch = installed;
  });

  test.each(FAILURES)("$name", async ({ body, call, error, status }) => {
    respond(body);
    const thrown = (await call().catch((e) => e)) as NetworkError;
    expect(thrown).toBeInstanceOf(error);
    if (status !== undefined) expect(thrown.statusCode).toBe(status);
  });

  test("a timeline error is a parse error", async () => {
    globalThis.fetch = (async (input: string | URL | Request) =>
      String(input).includes("/api/graphql/")
        ? new Response('{"errors":[{"message":"Rate limit"}]}')
        : new Response(
            '<script>{"userID":"100064"}</script>',
          )) as unknown as typeof fetch;
    await expect(account()).rejects.toThrow(/Rate limit/);
  });
});
