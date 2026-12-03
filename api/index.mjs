// Vercel serverless entry: every /api/* request is rewritten here (vercel.json) and handled by the IRIMS Express app.
// server/dist is built by `npm run build` before Vercel packages this function.
import { createApp } from '../server/dist/app.js';

export default createApp();
