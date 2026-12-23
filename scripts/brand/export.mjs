// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Writes every committed picture of the mark into docs/brand/ from the one
 * drawing in apps/dashboard/src/assets/. Run `pnpm brand:export` after a
 * change to the shape or its colours; the tests fail while a file is behind.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = new URL('../../', import.meta.url);
const compiled = (name) => import(new URL(`apps/dashboard/dist/assets/${name}.js`, root).href);
const [{ gogglesMarkSvg }, { renderAvatarPng, renderSocialPreviewPng }] = await Promise.all([
  compiled('goggles-mark'),
  compiled('brandmark'),
]);

const SPDX = `<!-- SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND -->
<!-- SPDX-License-Identifier: Apache-2.0 -->
`;

const files = {
  'goggles-mark-dark.svg': SPDX + gogglesMarkSvg({ theme: 'dark', background: false }),
  'goggles-mark-light.svg': SPDX + gogglesMarkSvg({ theme: 'light', background: false }),
  'goggles-mark-founder.svg': SPDX + gogglesMarkSvg({ edition: 'founder' }),
  'avatar.png': renderAvatarPng(),
  'social-preview.png': renderSocialPreviewPng(),
};

const folder = new URL('docs/brand/', root);
for (const [name, content] of Object.entries(files)) writeFileSync(new URL(name, folder), content);
console.log(`brand: ${Object.keys(files).length} files in ${fileURLToPath(folder)}`);
