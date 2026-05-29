/**
 * local server entry file, for local development
 */
import app from './app.js';
import { wsHandler } from './websocket/handler.js';

const PORT = process.env.PORT || 3001;

const server = app.listen(PORT, () => {
  console.log(`Server ready on port ${PORT}`);
  wsHandler.initialize(server);
});

process.on('SIGTERM', () => {
  console.log('SIGTERM signal received');
  wsHandler.close();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

process.on('SIGINT', () => {
  console.log('SIGINT signal received');
  wsHandler.close();
  server.close(() => {
    console.log('Server closed');
    process.exit(0);
  });
});

export default app;