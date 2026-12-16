import { createApiApp } from '../src/server/createApiApp.js';

const app = createApiApp();

export default function handler(
  req: Parameters<typeof app>[0],
  res: Parameters<typeof app>[1]
) {
  return app(req, res);
}
