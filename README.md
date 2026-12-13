# Trip Cost Splitter

Allora, io ho costruito una sorta di app, eh, che puoi vedere dal file HTML che ti ho inviato. Vorrei però farla diventare una app vera e propria. Eeeh, quindi uguale, poi la vorrei modificare, però vorrei partire da questaaa, mh, file che è, eh, un file di cassa comune che serve per calcolare la cassa comune nei viaggi, eh, che deriva da un foglio Excel con delle varie, mh, eh, delle varie opzioni

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/4acb3664-b34f-40ed-9a32-fc5da409de79).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Cassa condivisa (dicembre 2026)

- Dati su Supabase (progetto `cassa-comune`), configurazione in `src/lib/remote.ts`.
- Il DOC accede con email e password e modifica; i partecipanti entrano con `/?invito=…` + PIN e vedono in sola lettura, aggiornato in tempo reale.
- Pubblicazione su Netlify: `netlify.toml` (comando `npm run build:static`, cartella `dist/client`).
