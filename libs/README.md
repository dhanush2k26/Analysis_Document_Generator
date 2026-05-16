Place vendor browser builds in this folder before using export OR rely on the CDN fallbacks included in `form.html`.

Local filenames (optional):
- `pizzip.js`
- `docxtemplater.js`
- `FileSaver.js`

Global symbols expected by the form:

- `window.PizZip`
- `window.docxtemplater`
- `window.saveAs`

CDN fallbacks added to `form.html`:

- PizZip: `https://unpkg.com/pizzip@3.1.5/dist/pizzip.min.js`
- Docxtemplater: `https://unpkg.com/docxtemplater@3.29.0/build/docxtemplater.js`
- FileSaver: `https://cdnjs.cloudflare.com/ajax/libs/FileSaver.js/2.0.5/FileSaver.min.js`

If your environment blocks CDN access, place the official vendor builds in this folder.
