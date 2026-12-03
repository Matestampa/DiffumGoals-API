const sharp = require("sharp");
const path = require("path");
const mk = (w, h, f, rgb) =>
  sharp({ create: { width: w, height: h, channels: 3, background: rgb } }).png().toFile(path.join(__dirname, "fixtures", f));
(async () => {
  await mk(100, 100, "goal.png", { r: 200, g: 50, b: 50 });
  await mk(100, 100, "completed.png", { r: 50, g: 200, b: 50 });
})();
