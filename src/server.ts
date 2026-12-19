// src/server.ts
import { createApp } from "./app";

const { app, store } = createApp();
const port = Number(process.env.PORT ?? 3000);

for (const w of store.warnings) console.warn(`[data] ${w}`);
app.listen(port, () => console.log(`Alcovia tools listening on http://localhost:${port}`));
