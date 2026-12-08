# Digital Labelling Studio

Projet React + TypeScript pour piloter la generation de labels digitaux
en gardant le parcours Studio historique.

## Lancement

```bash
npm install
npm run dev
```

- URL: `http://localhost:5510`
- Studio: `#/studio`
- Label final: `view.html?p=<product>&b=<brand>&r=<regulation>&l=<lang>`

## Scripts

- `npm run dev`
- `npm run typecheck`
- `npm run build`
- `npm run build:pages`
- `npm run preview`

## Structure

- `src/pages/StudioPage.tsx` (parcours studio)
- `src/pages/LabelPage.tsx` (rendu label)
- `src/engine.ts` (regles blocks + validations)
- `src/data.ts` (chargement catalog/data)
- `data/`
- `assets/`
