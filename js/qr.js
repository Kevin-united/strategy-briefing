/* Tiny wrapper around the vendored qrcode-generator. EPQR.svg(text) -> inline SVG string. */
(function (root) {
  "use strict";
  function svg(text, opts) {
    opts = opts || {};
    var q = root.qrcode(0, opts.level || "M");
    q.addData(String(text), "Byte");
    q.make();
    return q.createSvgTag({ cellSize: 4, margin: opts.margin == null ? 2 : opts.margin, scalable: true });
  }
  root.EPQR = { svg: svg };
})(typeof window !== "undefined" ? window : globalThis);
