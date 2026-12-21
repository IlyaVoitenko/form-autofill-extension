import { buildExtension } from './build-extension.js';

export default async function globalSetup() {
  await buildExtension();
}
