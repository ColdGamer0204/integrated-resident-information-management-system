import { createApp } from './app.js';
import { authMode, config } from './shared/config.js';

createApp().listen(config.port, () => {
  console.log(`IRIMS server running on http://localhost:${config.port}`);
  if (authMode() === 'demo') {
    console.warn('Supabase is not configured: using DEMO sign-in and the local JSON data store (.local-data/). Development only.');
  }
});
