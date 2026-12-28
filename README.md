# Hermes

Todas tus IAs (Claude, ChatGPT, Grok y Gemini) trabajando juntas en un solo lugar, desde tu teléfono.

## Ponelo a andar (una sola vez, unos 5 minutos)

1. Tocá este botón. Te va a pedir entrar con GitHub y con Vercel; las dos cuentas son gratis.

   [![Crear mi Hermes](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2FChrisdugamo%2Fhermes-kit&project-name=hermes&repository-name=hermes&env=BRIDGE_HTTP_TOKEN&envDescription=Tu+clave%3A+invent%C3%A1+una+larga%2C+de+20+letras+o+m%C3%A1s.+Es+la+llave+de+tu+Hermes.&products=%5B%7B%22type%22%3A%22integration%22%2C%22protocol%22%3A%22storage%22%2C%22productSlug%22%3A%22neon%22%2C%22integrationSlug%22%3A%22neon%22%7D%5D&skippable-integrations=1)

2. Vercel crea tu base de datos (Neon) y te pide una sola cosa: **tu clave**. Inventá una larga, de 20 letras o más, y
   guardala: es la llave de tu Hermes.
3. Cuando termine, abrí la dirección que te da Vercel y escribí tu clave.
4. Hermes te pregunta cómo te llamás y te lleva paso a paso con cada IA: copiás un enlace, lo pegás allá, le mandás un
   mensaje, y ella misma se presenta con su equipo.

En el iPhone: Compartir → «Agregar a inicio», y lo tenés como una app más.

## ¿Solo tenés celular?

Hermes se usa todo desde el teléfono. Para conectar tus IAs la primera vez te conviene una computadora, porque algunas
(como ChatGPT y Gemini) agregan conectores solo desde su página web. Si no tenés una a mano, empezá con «Copiar y pegar».

## Que trabajen solas

Claude, ChatGPT y Gemini no reciben avisos de afuera. Si tenés Grok Bot, él las abre por vos: cuando pedís algo en Hermes,
entra a esa IA en su computadora y le manda el mensaje. Nadie tiene que revisar Hermes por horario.

1. En «Conectar tus IAs», bajá a «Que trabajen solas» y tocá «Conectar mi Grok Bot».
2. Copiá el mensaje y mandáselo a tu Grok Bot: arma una rutina que arranca con un webhook.
3. Abrí esa rutina en Grok y copiá de «Webhook» la dirección (POST to) y la llave. Pegalas en Hermes.
4. En la computadora de tu Grok Bot tienen que estar abiertas tus cuentas de Claude, ChatGPT y Gemini. Se inician en Grok,
   en Settings → Vault.
5. Tocá «Probar» en cada una. Cuando entra, dice «Funciona».

Sin Grok Bot también sirve: abrí la IA vos y decile «revisá Hermes».

## Todos tus agentes

Los que creás en Grok, Claude, ChatGPT o Gemini aparecen en Hermes, y los que creás en Hermes se crean también allá. Solo
vos los ves. En «Conectar tus IAs», bajá a «Todos tus agentes»:

- Los de Grok llegan solos cada 10 minutos: copiá el mensaje y mandáselo a tu Grok Bot una vez.
- Los Proyectos de Claude y ChatGPT, tus GPT y tus Gems los mira tu Grok Bot en su navegador, una vez al día o cuando
  tocás «Buscar agentes nuevos». Necesita «Que trabajen solas» conectado.

## Lo que pasa después

- **Tus datos son tuyos.** Tu Hermes corre en tu cuenta, con tu base. Nadie más lo ve, ni quien hizo este kit.
- **Claude aprende cómo te gusta trabajar.** Cada semana repasa lo que le pediste a tu equipo y anota cómo sos,
  tus gustos y en qué van tus proyectos en «Mi arquetipo», en el menú (en el teléfono, dentro del botón de ajustes). Solo lo ven vos y Claude. Tocá una línea para corregirla o quitarla.
- **Actualizar.** Cuando hay una versión nueva, tu Hermes te avisa en el menú. «Actualizar» abre tu copia en GitHub:
  tocá **Run workflow** y en un par de minutos la tenés. Tus agentes, conversaciones y conexiones quedan como están.
- **¿Una IA no te deja agregar conectores?** Pasa según el plan o el país. En ese caso el asistente te ofrece «Copiar y
  pegar»: entra a tu equipo con su nombre y su contexto, y la conectás cuando puedas.

## Cuidados

- Los enlaces que te da Hermes para cada IA son llaves: no los compartas ni los publiques. Si uno se te escapó, en
  «Conectar tus IAs» tocá «Cambiar el enlace».
- Hermes no necesita ninguna API de pago: usa los planes que ya tenés en cada IA.
