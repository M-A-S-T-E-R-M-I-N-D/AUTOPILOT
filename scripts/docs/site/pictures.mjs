// SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
// SPDX-License-Identifier: Apache-2.0

/**
 * Writes the size of each picture into its tag, so the text under it does not
 * jump when the picture arrives. A PNG holds its width and height at a fixed
 * place, right after its signature.
 */

const PNG_SIGNATURE = '89504e470d0a1a0a';
const WIDTH_AT = 16;
const HEIGHT_AT = 20;

/**
 * @param {Buffer} png
 * @param {string} path
 */
function sizeOf(png, path) {
  if (png.subarray(0, 8).toString('hex') !== PNG_SIGNATURE)
    throw new Error(`docs site: ${path} is not a PNG`);
  return { width: png.readUInt32BE(WIDTH_AT), height: png.readUInt32BE(HEIGHT_AT) };
}

/**
 * @param {string} html
 * @param {(path: string) => Buffer} read
 * @returns {string}
 */
export function withPictureSizes(html, read) {
  return html.replace(/<img src="(img\/[^"]+)"/g, (tag, path) => {
    const { width, height } = sizeOf(read(path), path);
    return `${tag} width="${width}" height="${height}"`;
  });
}
