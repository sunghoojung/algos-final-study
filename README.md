# CLRS Final Study

Local-only CLRS study browser generated from `textbook.pdf`. It runs as a Vite/React app and stores study progress only in your browser.

## Prerequisites

- Node.js and npm
- `pdftotext`, used by `npm run generate:data`
- `curl` and `unzip`, used when answer sources need to be downloaded

On macOS, `pdftotext` is usually available through Poppler:

```sh
brew install poppler
```

## First-Time Setup

From the project directory:

```sh
npm install
npm run generate:data
npm run check:data
npm run dev
```

Then open:

```text
http://127.0.0.1:5173/
```

## Daily Startup

After dependencies and data have already been generated, start the app with:

```sh
npm run dev
```

If port `5173` is already in use, Vite will print the alternate local URL in the terminal.

## Build

Create a production build:

```sh
npm run build
```

Preview the production build locally:

```sh
npm run preview
```

## Data

- `src/data/problems.json` is extracted from the local PDF with `pdftotext`.
- `src/data/answers.json` imports available Markdown answers from `icefox-saber/CLRS`, then falls back to the Rutgers CLRS solution PDFs for missing answers.
- `data/review-report.md` lists counts, parsing review flags, figure/table review flags, and missing answers.
- Progress is stored only in browser `localStorage` under `clrs-final-study-progress-v1`.

To move progress to another computer, use the app header's **Export** button to download a progress JSON file. On the other computer, run the app and use **Import** to load that JSON file into that browser.

Regenerate the data after changing `textbook.pdf` or the data scripts:

```sh
npm run generate:data
npm run check:data
```

## Troubleshooting

If `npm run generate:data` fails with `pdftotext` not found, install Poppler and run the command again.

If answer downloads fail, rerun `npm run generate:data` once the network is available. Downloaded answer sources are cached under `.cache/`.

If the app opens but your progress looks reset, check that you are using the same browser and local URL. Progress is browser-local and is not synced to files.
