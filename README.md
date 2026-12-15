# Portfolio

Static portfolio built with Astro, Tailwind CSS and GSAP. React is available for interactive islands.

```sh
npm install
npm run dev      # local dev server at http://localhost:4321
npm run build    # static site in dist/
npm run preview  # serve the built site
```

- Home page: `src/pages/index.astro`
- Project list: `src/data/projects.js`
- One page per project: `src/pages/projects/<slug>.astro`
- Design tokens (colours, font, tracking): `src/styles/global.css`
