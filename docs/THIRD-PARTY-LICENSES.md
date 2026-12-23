<!--
SPDX-FileCopyrightText: 2026 1337 · REL AZEUS · MΔSTERMIND
SPDX-License-Identifier: Apache-2.0
-->

# Third-party licenses

Every npm package this repository depends on (production and development),
with its declared license — regenerated with `pnpm licenses list --json`
(this file) whenever the dependency set changes. AUTOPILOT copies no npm
package into its own tree; they are installed from the public registry by
`pnpm install`. See [`THANKS.md`](../THANKS.md) for the humans behind them.

## Copied into the product

Two kinds of third-party work ship inside AUTOPILOT's own tree rather than
through `pnpm install`, each with its complete upstream license text:

- **Lucide** icons (ISC; the icons Lucide derived from Feather also carry
  Feather's MIT notice) — only the shapes in use, copied as data into
  `apps/dashboard/src/web/icons.ts`; license at
  [`LICENSES/ISC.txt`](../LICENSES/ISC.txt).
- **Barlow**, **Barlow Condensed** and **Assistant** typefaces (SIL OFL-1.1),
  as latin and Hebrew subsets, self-hosted from
  `apps/dashboard/src/assets/font-data.ts`; license at
  [`LICENSES/OFL-1.1.txt`](../LICENSES/OFL-1.1.txt), with each family's
  upstream notice beside the font data (`OFL-barlow.txt`,
  `OFL-barlow-condensed.txt`, `OFL-assistant.txt`).

## npm packages

| package | version(s) | license |
| --- | --- | --- |
| @asamuzakjp/css-color | 7.0.0 | MIT |
| @asamuzakjp/dom-selector | 9.2.2 | MIT |
| @babel/code-frame | 7.29.7, 8.0.0 | MIT |
| @babel/compat-data | 8.0.0 | MIT |
| @babel/core | 8.0.1 | MIT |
| @babel/generator | 8.0.0 | MIT |
| @babel/helper-annotate-as-pure | 8.0.0 | MIT |
| @babel/helper-compilation-targets | 8.0.0 | MIT |
| @babel/helper-create-class-features-plugin | 8.0.1 | MIT |
| @babel/helper-globals | 8.0.0 | MIT |
| @babel/helper-member-expression-to-functions | 8.0.0 | MIT |
| @babel/helper-module-imports | 8.0.0 | MIT |
| @babel/helper-module-transforms | 8.0.1 | MIT |
| @babel/helper-optimise-call-expression | 8.0.0 | MIT |
| @babel/helper-plugin-utils | 8.0.1 | MIT |
| @babel/helper-replace-supers | 8.0.1 | MIT |
| @babel/helper-skip-transparent-expression-wrappers | 8.0.0 | MIT |
| @babel/helper-string-parser | 7.29.7, 8.0.0 | MIT |
| @babel/helper-validator-identifier | 7.29.7, 8.0.4 | MIT |
| @babel/helper-validator-option | 8.0.0 | MIT |
| @babel/helpers | 8.0.0 | MIT |
| @babel/parser | 7.29.8, 8.0.4 | MIT |
| @babel/plugin-proposal-decorators | 8.0.2 | MIT |
| @babel/plugin-syntax-decorators | 8.0.1 | MIT |
| @babel/plugin-syntax-jsx | 8.0.1 | MIT |
| @babel/plugin-syntax-typescript | 8.0.3 | MIT |
| @babel/plugin-transform-destructuring | 8.0.1 | MIT |
| @babel/plugin-transform-explicit-resource-management | 8.0.1 | MIT |
| @babel/plugin-transform-modules-commonjs | 8.0.1 | MIT |
| @babel/plugin-transform-react-display-name | 8.0.1 | MIT |
| @babel/plugin-transform-react-jsx | 8.0.1 | MIT |
| @babel/plugin-transform-react-jsx-development | 8.0.1 | MIT |
| @babel/plugin-transform-react-pure-annotations | 8.0.1 | MIT |
| @babel/plugin-transform-typescript | 8.0.1 | MIT |
| @babel/preset-react | 8.0.1 | MIT |
| @babel/preset-typescript | 8.0.1 | MIT |
| @babel/template | 8.0.0 | MIT |
| @babel/traverse | 8.0.4 | MIT |
| @babel/types | 7.29.8, 8.0.5 | MIT |
| @bcoe/v8-coverage | 1.0.2 | MIT |
| @bramus/specificity | 2.4.2 | MIT |
| @cacheable/memory | 2.2.0 | MIT |
| @cacheable/utils | 2.5.0 | MIT |
| @commitlint/cli | 21.2.3 | MIT |
| @commitlint/config-conventional | 21.2.3 | MIT |
| @commitlint/config-validator | 21.2.3 | MIT |
| @commitlint/ensure | 21.2.3 | MIT |
| @commitlint/execute-rule | 21.0.1 | MIT |
| @commitlint/format | 21.2.3 | MIT |
| @commitlint/is-ignored | 21.2.3 | MIT |
| @commitlint/lint | 21.2.3 | MIT |
| @commitlint/load | 21.2.3 | MIT |
| @commitlint/message | 21.2.0 | MIT |
| @commitlint/parse | 21.2.3 | MIT |
| @commitlint/read | 21.2.3 | MIT |
| @commitlint/resolve-extends | 21.2.3 | MIT |
| @commitlint/rules | 21.2.3 | MIT |
| @commitlint/to-lines | 21.0.1 | MIT |
| @commitlint/top-level | 21.2.0 | MIT |
| @commitlint/types | 21.2.3 | MIT |
| @conventional-changelog/git-client | 3.1.2 | MIT |
| @conventional-changelog/template | 1.4.0 | MIT |
| @csstools/color-helpers | 6.1.1 | MIT-0 |
| @csstools/css-calc | 3.4.0 | MIT |
| @csstools/css-color-parser | 4.2.3 | MIT |
| @csstools/css-parser-algorithms | 4.0.0 | MIT |
| @csstools/css-syntax-patches-for-csstree | 1.1.14 | MIT-0 |
| @csstools/css-tokenizer | 4.0.1 | MIT |
| @esbuild/win32-x64 | 0.28.2 | MIT |
| @eslint-community/eslint-utils | 4.10.1 | MIT |
| @eslint-community/regexpp | 4.12.2 | MIT |
| @eslint/config-array | 0.23.5 | Apache-2.0 |
| @eslint/config-helpers | 0.7.0 | Apache-2.0 |
| @eslint/core | 1.2.1 | Apache-2.0 |
| @eslint/js | 10.0.1 | MIT |
| @eslint/object-schema | 3.0.5 | Apache-2.0 |
| @eslint/plugin-kit | 0.7.3 | Apache-2.0 |
| @exodus/bytes | 1.15.1 | MIT |
| @hono/node-server | 2.1.0 | MIT |
| @humanfs/core | 0.19.2 | Apache-2.0 |
| @humanfs/node | 0.16.8 | Apache-2.0 |
| @humanfs/types | 0.15.0 | Apache-2.0 |
| @humanwhocodes/module-importer | 1.0.1 | Apache-2.0 |
| @humanwhocodes/retry | 0.4.3 | Apache-2.0 |
| @inquirer/ansi | 2.0.7 | MIT |
| @inquirer/checkbox | 5.2.1 | MIT |
| @inquirer/confirm | 6.1.1 | MIT |
| @inquirer/core | 11.2.1 | MIT |
| @inquirer/editor | 5.2.2 | MIT |
| @inquirer/expand | 5.1.1 | MIT |
| @inquirer/external-editor | 3.0.3 | MIT |
| @inquirer/figures | 2.0.7 | MIT |
| @inquirer/input | 5.1.2 | MIT |
| @inquirer/number | 4.1.1 | MIT |
| @inquirer/password | 5.1.1 | MIT |
| @inquirer/prompts | 8.5.2 | MIT |
| @inquirer/rawlist | 5.3.1 | MIT |
| @inquirer/search | 4.2.1 | MIT |
| @inquirer/select | 5.2.1 | MIT |
| @inquirer/type | 4.0.7 | MIT |
| @jridgewell/gen-mapping | 0.3.13 | MIT |
| @jridgewell/resolve-uri | 3.1.2 | MIT |
| @jridgewell/sourcemap-codec | 1.6.0 | MIT |
| @jridgewell/trace-mapping | 0.3.31 | MIT |
| @keyv/bigmap | 1.3.1 | MIT |
| @keyv/serialize | 1.1.1 | MIT |
| @modelcontextprotocol/sdk | 1.31.0 | MIT |
| @oxc-parser/binding-win32-x64-msvc | 0.150.0 | MIT |
| @oxc-project/types | 0.150.0, 0.152.0 | MIT |
| @oxc-resolver/binding-win32-x64-msvc | 11.24.2 | MIT |
| @playwright/test | 1.63.0 | Apache-2.0 |
| @rolldown/binding-win32-x64-msvc | 1.2.12 | MIT |
| @rolldown/pluginutils | 1.0.1 | MIT |
| @sec-ant/readable-stream | 0.4.1 | MIT |
| @simple-libs/child-process-utils | 2.0.0 | MIT |
| @simple-libs/stream-utils | 2.0.0 | MIT |
| @sindresorhus/merge-streams | 4.0.0 | MIT |
| @standard-schema/spec | 1.1.0 | MIT |
| @stryker-mutator/api | 10.0.0 | Apache-2.0 |
| @stryker-mutator/core | 10.0.0 | Apache-2.0 |
| @stryker-mutator/instrumenter | 10.0.0 | Apache-2.0 |
| @stryker-mutator/util | 10.0.0 | Apache-2.0 |
| @stryker-mutator/vitest-runner | 10.0.0 | Apache-2.0 |
| @types/better-sqlite3 | 7.6.13 | MIT |
| @types/chai | 5.2.3 | MIT |
| @types/deep-eql | 4.0.2 | MIT |
| @types/esrecurse | 4.3.1 | MIT |
| @types/estree | 1.0.9 | MIT |
| @types/gensync | 1.0.5 | MIT |
| @types/jsesc | 2.5.1 | MIT |
| @types/json-schema | 7.0.15 | MIT |
| @types/node | 26.6.3 | MIT |
| @typescript-eslint/eslint-plugin | 8.71.0 | MIT |
| @typescript-eslint/parser | 8.71.0 | MIT |
| @typescript-eslint/project-service | 8.71.0 | MIT |
| @typescript-eslint/scope-manager | 8.71.0 | MIT |
| @typescript-eslint/tsconfig-utils | 8.71.0 | MIT |
| @typescript-eslint/type-utils | 8.71.0 | MIT |
| @typescript-eslint/types | 8.71.0 | MIT |
| @typescript-eslint/typescript-estree | 8.71.0 | MIT |
| @typescript-eslint/utils | 8.71.0 | MIT |
| @typescript-eslint/visitor-keys | 8.71.0 | MIT |
| @vitest/coverage-v8 | 4.1.11 | MIT |
| @vitest/expect | 4.1.11 | MIT |
| @vitest/mocker | 4.1.11 | MIT |
| @vitest/pretty-format | 4.1.11 | MIT |
| @vitest/runner | 4.1.11 | MIT |
| @vitest/snapshot | 4.1.11 | MIT |
| @vitest/spy | 4.1.11 | MIT |
| @vitest/utils | 4.1.11 | MIT |
| accepts | 2.0.0 | MIT |
| acorn | 8.18.0 | MIT |
| acorn-jsx | 5.3.2 | MIT |
| ajv | 6.15.0, 8.20.0 | MIT |
| ajv-formats | 3.0.1 | MIT |
| angular-html-parser | 10.11.0 | MIT |
| ansi-regex | 6.3.0 | MIT |
| ansi-styles | 6.2.3 | MIT |
| argparse | 2.0.1 | Python-2.0 |
| argue-cli | 3.2.0 | MIT |
| assertion-error | 2.0.1 | MIT |
| ast-v8-to-istanbul | 1.0.6 | MIT |
| axe-core | 4.13.0 | MPL-2.0 |
| balanced-match | 4.0.4 | MIT |
| base64-js | 1.5.1 | MIT |
| baseline-browser-mapping | 2.11.13 | Apache-2.0 |
| better-sqlite3 | 12.11.1 | MIT |
| bidi-js | 1.1.0 | MIT |
| bindings | 1.5.0 | MIT |
| bl | 4.1.0 | MIT |
| body-parser | 2.3.0 | MIT |
| brace-expansion | 5.0.12 | MIT |
| browserslist | 4.28.8 | MIT |
| buffer | 5.7.1 | MIT |
| bytes | 3.1.2 | MIT |
| cacheable | 2.5.0 | MIT |
| call-bind-apply-helpers | 1.0.2 | MIT |
| call-bound | 1.0.4 | MIT |
| callsites | 3.1.0 | MIT |
| caniuse-lite | 1.0.30001809 | CC-BY-4.0 |
| chai | 6.2.2 | MIT |
| chalk | 5.6.2 | MIT |
| chardet | 2.2.0 | MIT |
| chownr | 1.1.4 | ISC |
| cli-width | 4.1.0 | ISC |
| cliui | 9.0.1 | ISC |
| commander | 14.0.3 | MIT |
| content-disposition | 1.1.0 | MIT |
| content-type | 1.0.5, 2.0.0 | MIT |
| conventional-changelog-angular | 9.4.0 | ISC |
| conventional-changelog-conventionalcommits | 10.4.0 | ISC |
| conventional-commits-parser | 7.1.2 | MIT |
| convert-source-map | 2.0.0 | MIT |
| cookie | 0.7.2 | MIT |
| cookie-signature | 1.2.2 | MIT |
| cors | 2.8.6 | MIT |
| cosmiconfig | 9.0.2 | MIT |
| cosmiconfig-typescript-loader | 6.3.0 | MIT |
| cross-spawn | 7.0.6 | MIT |
| css-tree | 3.2.1 | MIT |
| data-urls | 7.0.0 | MIT |
| debug | 4.4.3 | MIT |
| decimal.js | 10.6.0 | MIT |
| decompress-response | 6.0.0 | MIT |
| deep-extend | 0.6.0 | MIT |
| deep-is | 0.1.4 | MIT |
| depd | 2.0.0 | MIT |
| des.js | 1.1.0 | MIT |
| detect-libc | 2.1.2 | Apache-2.0 |
| diff-match-patch | 1.0.5 | Apache-2.0 |
| dunder-proto | 1.0.1 | MIT |
| ee-first | 1.1.1 | MIT |
| electron-to-chromium | 1.5.404 | ISC |
| emoji-regex | 10.6.0 | MIT |
| empathic | 2.0.1 | MIT |
| encodeurl | 2.0.0 | MIT |
| end-of-stream | 1.4.5 | MIT |
| entities | 8.1.0 | BSD-2-Clause |
| env-paths | 2.2.1 | MIT |
| error-ex | 1.3.4 | MIT |
| es-define-property | 1.0.1 | MIT |
| es-errors | 1.3.0 | MIT |
| es-module-lexer | 2.3.2 | MIT |
| es-object-atoms | 1.1.2 | MIT |
| es-toolkit | 1.52.0 | MIT |
| esbuild | 0.28.2 | MIT |
| escalade | 3.2.0 | MIT |
| escape-html | 1.0.3 | MIT |
| escape-string-regexp | 4.0.0 | MIT |
| eslint | 10.11.0 | MIT |
| eslint-config-prettier | 10.1.8 | MIT |
| eslint-scope | 9.1.2 | BSD-2-Clause |
| eslint-visitor-keys | 3.4.3, 5.0.1 | Apache-2.0 |
| espree | 11.2.0 | BSD-2-Clause |
| esquery | 1.7.0 | BSD-3-Clause |
| esrecurse | 4.3.0 | BSD-2-Clause |
| estraverse | 5.3.0 | BSD-2-Clause |
| estree-walker | 3.0.3 | MIT |
| esutils | 2.0.3 | BSD-2-Clause |
| etag | 1.8.1 | MIT |
| eventsource | 3.0.7 | MIT |
| eventsource-parser | 3.1.0 | MIT |
| execa | 9.6.1 | MIT |
| expand-template | 2.0.3 | (MIT OR WTFPL) |
| expect-type | 1.4.0 | Apache-2.0 |
| express | 5.2.1 | MIT |
| express-rate-limit | 8.6.2 | MIT |
| fast-deep-equal | 3.1.3 | MIT |
| fast-json-stable-stringify | 2.1.0 | MIT |
| fast-levenshtein | 2.0.6 | MIT |
| fast-string-truncated-width | 3.0.3 | MIT |
| fast-string-width | 3.0.2 | MIT |
| fast-uri | 3.1.8 | BSD-3-Clause |
| fast-wrap-ansi | 0.2.2 | MIT |
| fd-package-json | 2.0.0 | MIT |
| fdir | 6.5.0 | MIT |
| figures | 6.1.0 | MIT |
| file-entry-cache | 11.1.5 | MIT |
| file-uri-to-path | 1.0.0 | MIT |
| finalhandler | 2.1.1 | MIT |
| find-up | 5.0.0 | MIT |
| flat-cache | 6.1.23 | MIT |
| flatted | 3.4.4 | ISC |
| formatly | 0.7.0 | MIT |
| forwarded | 0.2.0 | MIT |
| fresh | 2.0.0 | MIT |
| fs-constants | 1.0.0 | MIT |
| function-bind | 1.1.2 | MIT |
| gensync | 1.0.0-beta.2 | MIT |
| get-caller-file | 2.0.5 | ISC |
| get-east-asian-width | 1.7.0 | MIT |
| get-intrinsic | 1.3.0 | MIT |
| get-proto | 1.0.1 | MIT |
| get-stream | 9.0.1 | MIT |
| get-tsconfig | 4.14.3 | MIT |
| github-from-package | 0.0.0 | MIT |
| glob-parent | 6.0.2 | ISC |
| global-directory | 5.0.0 | MIT |
| globals | 17.12.0 | MIT |
| gopd | 1.2.0 | MIT |
| has-flag | 4.0.0 | MIT |
| has-symbols | 1.1.0 | MIT |
| hashery | 1.5.1 | MIT |
| hasown | 2.0.4 | MIT |
| hono | 4.13.7 | MIT |
| hookified | 1.15.1, 2.2.0 | MIT |
| html-encoding-sniffer | 7.0.0 | MIT |
| html-escaper | 2.0.2 | MIT |
| http-errors | 2.0.1 | MIT |
| human-signals | 8.0.1 | Apache-2.0 |
| husky | 9.1.7 | MIT |
| iconv-lite | 0.7.3 | MIT |
| ieee754 | 1.2.1 | BSD-3-Clause |
| ignore | 5.3.2, 7.0.11 | MIT |
| import-fresh | 3.3.1 | MIT |
| import-meta-resolve | 4.2.0 | MIT |
| imurmurhash | 0.1.4 | MIT |
| inherits | 2.0.4 | ISC |
| ini | 1.3.8, 6.0.0 | ISC |
| ip-address | 10.7.2 | MIT |
| ipaddr.js | 1.9.1 | MIT |
| is-arrayish | 0.2.1 | MIT |
| is-extglob | 2.1.1 | MIT |
| is-glob | 4.0.3 | MIT |
| is-plain-obj | 4.1.0 | MIT |
| is-potential-custom-element-name | 1.0.1 | MIT |
| is-promise | 4.0.0 | MIT |
| is-stream | 4.0.1 | MIT |
| is-unicode-supported | 2.1.0 | MIT |
| isexe | 2.0.0 | ISC |
| istanbul-lib-coverage | 3.2.2 | BSD-3-Clause |
| istanbul-lib-report | 3.0.1 | BSD-3-Clause |
| istanbul-reports | 3.2.0 | BSD-3-Clause |
| jiti | 2.6.1, 2.7.0 | MIT |
| jose | 6.2.8 | MIT |
| js-md4 | 0.3.2 | MIT |
| js-tokens | 4.0.0, 10.0.0 | MIT |
| js-yaml | 4.3.2 | MIT |
| jsdom | 30.1.1 | MIT |
| jsesc | 3.1.0 | MIT |
| json-parse-even-better-errors | 2.3.1 | MIT |
| json-rpc-2.0 | 1.7.1 | MIT |
| json-schema-traverse | 0.4.1, 1.0.0 | MIT |
| json-schema-typed | 8.0.2 | BSD-2-Clause |
| json-stable-stringify-without-jsonify | 1.0.1 | MIT |
| json5 | 2.2.3 | MIT |
| keyv | 5.6.0 | MIT |
| knip | 6.39.0 | ISC |
| levn | 0.4.1 | MIT |
| lightningcss | 1.33.0 | MPL-2.0 |
| lightningcss-win32-x64-msvc | 1.33.0 | MPL-2.0 |
| lines-and-columns | 1.2.4 | MIT |
| locate-path | 6.0.0 | MIT |
| lodash.groupby | 4.6.0 | MIT |
| lru-cache | 11.5.3 | BlueOak-1.0.0 |
| magic-string | 0.30.21 | MIT |
| magicast | 0.5.5 | MIT |
| make-dir | 4.0.0 | MIT |
| math-intrinsics | 1.1.0 | MIT |
| mdn-data | 2.27.1 | CC0-1.0 |
| media-typer | 1.1.1 | MIT |
| merge-descriptors | 2.0.0 | MIT |
| mime-db | 1.54.0 | MIT |
| mime-types | 3.0.2 | MIT |
| mimic-response | 3.1.0 | MIT |
| minimalistic-assert | 1.0.1 | ISC |
| minimatch | 10.2.5, 10.2.6 | BlueOak-1.0.0 |
| minimist | 1.2.8 | MIT |
| mkdirp-classic | 0.5.3 | MIT |
| ms | 2.1.3 | MIT |
| mutation-server-protocol | 0.4.1 | Apache-2.0 |
| mutation-testing-elements | 3.8.4 | Apache-2.0 |
| mutation-testing-metrics | 3.8.4 | Apache-2.0 |
| mutation-testing-report-schema | 3.8.4 | Apache-2.0 |
| mute-stream | 3.0.0 | ISC |
| nanoid | 3.3.19 | MIT |
| napi-build-utils | 2.0.0 | MIT |
| natural-compare | 1.4.0 | MIT |
| negotiator | 1.0.0 | MIT |
| node-abi | 3.94.0 | MIT |
| node-releases | 2.0.53 | MIT |
| npm-run-path | 6.0.0 | MIT |
| object-assign | 4.1.1 | MIT |
| object-inspect | 1.13.4 | MIT |
| obug | 2.2.1 | MIT |
| on-finished | 2.4.1 | MIT |
| once | 1.4.0 | ISC |
| optionator | 0.9.4 | MIT |
| oxc-parser | 0.150.0 | MIT |
| oxc-resolver | 11.24.2 | MIT |
| p-limit | 3.1.0 | MIT |
| p-locate | 5.0.0 | MIT |
| package-manager-detector | 1.8.0 | MIT |
| parent-module | 1.0.1 | MIT |
| parse-json | 5.2.0 | MIT |
| parse-ms | 4.0.0 | MIT |
| parse5 | 8.0.1 | MIT |
| parseurl | 1.3.3 | MIT |
| path-exists | 4.0.0 | MIT |
| path-key | 3.1.1, 4.0.0 | MIT |
| path-to-regexp | 8.4.2 | MIT |
| pathe | 2.0.3 | MIT |
| picocolors | 1.1.1 | ISC |
| picomatch | 4.0.7 | MIT |
| pkce-challenge | 5.0.1 | MIT |
| playwright | 1.63.0 | Apache-2.0 |
| playwright-core | 1.63.0 | Apache-2.0 |
| postcss | 8.5.28 | MIT |
| prebuild-install | 7.1.3 | MIT |
| prelude-ls | 1.2.1 | MIT |
| prettier | 3.9.9 | MIT |
| pretty-ms | 9.3.0 | MIT |
| progress | 2.0.3 | MIT |
| proxy-addr | 2.0.7 | MIT |
| pump | 3.0.4 | MIT |
| punycode | 2.3.1 | MIT |
| qified | 0.10.1 | MIT |
| qrcode-generator | 2.0.4 | MIT |
| qs | 6.16.0 | BSD-3-Clause |
| range-parser | 1.3.0 | MIT |
| raw-body | 3.0.2 | MIT |
| rc | 1.2.8 | (BSD-2-Clause OR MIT OR Apache-2.0) |
| readable-stream | 3.6.2 | MIT |
| require-from-string | 2.0.2 | MIT |
| resolve-from | 4.0.0, 5.0.0 | MIT |
| resolve-pkg-maps | 1.0.0 | MIT |
| rolldown | 1.2.12 | MIT |
| router | 2.2.0 | MIT |
| rxjs | 7.8.2 | Apache-2.0 |
| safe-buffer | 5.2.1 | MIT |
| safer-buffer | 2.1.2 | MIT |
| saxes | 6.0.0 | ISC |
| semver | 7.8.5 | ISC |
| send | 1.2.1 | MIT |
| serve-static | 2.2.1 | MIT |
| setprototypeof | 1.2.0 | ISC |
| shebang-command | 2.0.0 | MIT |
| shebang-regex | 3.0.0 | MIT |
| side-channel | 1.1.1 | MIT |
| side-channel-list | 1.0.1 | MIT |
| side-channel-map | 1.0.1 | MIT |
| side-channel-weakmap | 1.0.2 | MIT |
| siginfo | 2.0.0 | ISC |
| signal-exit | 4.1.0 | ISC |
| simple-concat | 1.0.1 | MIT |
| simple-get | 4.0.1 | MIT |
| smol-toml | 1.8.0 | BSD-3-Clause |
| source-map | 0.7.6 | BSD-3-Clause |
| source-map-js | 1.2.1 | BSD-3-Clause |
| sqlite-vec | 0.1.9 | MIT OR Apache |
| sqlite-vec-windows-x64 | 0.1.9 | MIT OR Apache |
| stackback | 0.0.2 | MIT |
| statuses | 2.0.2 | MIT |
| std-env | 4.2.0 | MIT |
| string-width | 7.2.0, 8.2.2 | MIT |
| string_decoder | 1.3.0 | MIT |
| strip-ansi | 7.2.0 | MIT |
| strip-final-newline | 4.0.0 | MIT |
| strip-json-comments | 2.0.1, 5.0.3 | MIT |
| supports-color | 7.2.0 | MIT |
| tar-fs | 2.1.5 | MIT |
| tar-stream | 2.2.0 | MIT |
| tinybench | 2.9.0 | MIT |
| tinyexec | 1.3.0, 1.3.1 | MIT |
| tinyglobby | 0.2.17 | MIT |
| tinyrainbow | 3.1.1 | MIT |
| tldts | 7.4.13 | MIT |
| tldts-core | 7.4.13 | MIT |
| toidentifier | 1.0.1 | MIT |
| tough-cookie | 6.0.2 | BSD-3-Clause |
| tr46 | 6.0.0 | MIT |
| tree-kill | 1.2.2 | MIT |
| ts-api-utils | 2.5.0 | MIT |
| tslib | 2.8.1 | 0BSD |
| tunnel | 0.0.6 | MIT |
| tunnel-agent | 0.6.0 | Apache-2.0 |
| type-check | 0.4.0 | MIT |
| type-is | 2.1.0 | MIT |
| typed-inject | 5.0.0 | Apache-2.0 |
| typed-rest-client | 2.3.1 | MIT |
| typescript | 6.0.3 | Apache-2.0 |
| typescript-eslint | 8.71.0 | MIT |
| unbash | 4.0.11 | ISC |
| underscore | 1.13.8 | MIT |
| undici | 8.10.2 | MIT |
| undici-types | 8.9.0 | MIT |
| unicorn-magic | 0.3.0 | MIT |
| unpipe | 1.0.0 | MIT |
| update-browserslist-db | 1.3.1 | MIT |
| uri-js | 4.4.1 | BSD-2-Clause |
| util-deprecate | 1.0.2 | MIT |
| vary | 1.1.2 | MIT |
| vite | 8.3.2 | MIT |
| vitest | 4.1.11 | MIT |
| w3c-xmlserializer | 6.0.0 | MIT |
| walk-up-path | 4.0.0 | ISC |
| weapon-regex | 2.0.4 | Apache-2.0 |
| webidl-conversions | 8.0.1 | BSD-2-Clause |
| whatwg-mimetype | 5.0.0 | MIT |
| whatwg-url | 16.0.1, 17.1.1 | MIT |
| which | 2.0.2 | ISC |
| why-is-node-running | 2.3.0 | MIT |
| word-wrap | 1.2.5 | MIT |
| wrap-ansi | 9.0.2 | MIT |
| wrappy | 1.0.2 | ISC |
| xml-name-validator | 5.0.0 | Apache-2.0 |
| xmlchars | 2.2.0 | MIT |
| y18n | 5.0.8 | ISC |
| yaml | 2.9.1 | ISC |
| yargs | 18.2.0 | MIT |
| yargs-parser | 22.0.0 | ISC |
| yocto-queue | 0.1.0 | MIT |
| yoctocolors | 2.2.0 | MIT |
| zod | 4.6.5 | MIT |
| zod-to-json-schema | 3.25.2 | ISC |

495 packages. No copyleft-strong (GPL/AGPL/SSPL), no unknown, no proprietary licenses — verified 2026-10-03.
