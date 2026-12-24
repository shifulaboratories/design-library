/** The gallery's own files, put into library.mjs when it is built. */
import app from "../gallery/app.js" with { type: "text" };
import look from "../gallery/app.css" with { type: "text" };
import frame from "../gallery/frame.html" with { type: "text" };
import draw from "../gallery/frame.js" with { type: "text" };
import page from "../gallery/index.html" with { type: "text" };

export const ASSETS: Record<string, string> = { "index.html": page, "app.js": app, "app.css": look, "frame.html": frame, "frame.js": draw };
