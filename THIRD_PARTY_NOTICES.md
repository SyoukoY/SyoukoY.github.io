# Third-Party Notices

## Design reference: PhotoFolio

This site's dark gallery layout, navigation structure and content model were designed
with reference to [PhotoFolio](https://github.com/guanqr/photo-folio) by Guanqr,
distributed under the MIT License. The visual reference used for this redesign was the
public site [photo.z41sarrebol.cn](https://photo.z41sarrebol.cn/); no photographs or
custom code from that site are included here.

The `themes/moonfolio` theme in this repository is an independent implementation for
this site; it does not bundle the upstream PhotoFolio templates or styles.

## Additional design references

- [Project Aperture](https://www.project-aperture.com/) was studied for browsing motion
  and image interaction patterns. No code, fonts or images from that site are bundled.
- The [Guanqr birdwatching series](https://photo.guanqr.com/series/birdwatching/) was used
  as a reference for the always-visible photo captions and the structured lightbox
  information panel. No photographs or code from that site are bundled.

```text
MIT License

Copyright (c) Guanqr

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## Fonts

The site self-hosts the following Fontsource font builds under `static/fonts/`:

- **Noto Serif SC** 5.3.1 — SIL Open Font License 1.1
- **Cormorant Garamond** 5.3.0 — SIL Open Font License 1.1

Full license texts are included in `static/fonts/licenses/`.

## Build-time tooling

- **Hugo** — Apache License 2.0. Only used to build the static site; not part of the
  published HTML.
- **sharp** (dev dependency) — Apache License 2.0. Used only locally by
  `tools/build-display-images.mjs` to generate display images; not shipped to the site.

## Images

The current eight displayed images are locally generated placeholder graphics and are
marked `SAMPLE` in the image itself. They are not photographs by the site owner and are
intended to be replaced before publication.
