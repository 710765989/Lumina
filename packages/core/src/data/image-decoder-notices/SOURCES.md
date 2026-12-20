# Replaceable image decoder modules

- libraw-wasm 1.6.0: https://github.com/ybouane/LibRaw-Wasm/tree/32fd36a9883a10c1632bc20073f1ea88cc60487a . Wrapper package metadata says ISC; underlying LibRaw 0.22.1 is separately licensed under LGPL-2.1/CDDL, Little CMS 2.19.1 under MIT. The upstream compilation script is retained. No upstream binary changes.
- libheif-js 1.23.7: https://github.com/catdad-experiments/libheif-js/tree/58e826020e6d52021d9351427a4c037cbc554212 . LGPL-3.0; upstream WASM build source: https://github.com/catdad-experiments/libheif-emscripten/tree/v1.23.7 . Decoder and codec notices are retained.

Binary modules are external files in dist/image-decoders, not inlined into the application bundle. They can be replaced with compatible rebuilt versions. Lumina does not prevent debugging or replacement of these modules. The build uses the WASM modules unchanged; libraw.js is renamed to libraw.mjs for Node module loading. Source archive checksums and package integrity are recorded in the workspace audit. No sample photos are distributed with the runtime.
