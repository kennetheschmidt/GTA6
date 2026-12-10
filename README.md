# Leonida VI – GTA VI companion

A fan-made GTA VI info site in the style of the Arc Raiders companion.
Data provided by [metaforge.app](https://metaforge.app/gta-6).

Pages: `index.html` (hub), `vehicles.html` (garage, stats, owned tracker),
`database.html` (every MetaForge category), `checklist.html` (achievements + garage progress).

`.github/workflows/refresh-data.yml` saves a daily copy of the MetaForge database to
`data/database.json`. Run it once from the Actions tab after the first push.
Until that file exists, pages fetch live from MetaForge (falling back to CORS proxies).
