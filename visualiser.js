/* ============================================================================
   VISUALISER: house photo in, same house with new windows out.
   Uses an image-editing model on Replicate (default: FLUX Kontext Pro).
   Env: REPLICATE_API_TOKEN, VISUALISER_MODEL (owner/name),
        VISUALISER_IMAGE_FIELD (input field name for the photo, default input_image)
   ========================================================================== */
const fs = require("fs");
const path = require("path");
const C = require("./catalog");
const D = require("./db");

const MODEL = () => process.env.VISUALISER_MODEL || "black-forest-labs/flux-kontext-pro";
const FIELD = () => process.env.VISUALISER_IMAGE_FIELD || "input_image";
const DIR = path.join(D.DATA_DIR, "vis");
fs.mkdirSync(DIR, { recursive: true });
const PRO_ALLOWANCE = 50; // visualisations per month on the Pro plan

const COLOUR_WORDS = {
  white: "white", anthWhite: "anthracite grey (RAL 7016)", blackWhite: "matt black", anthBoth: "anthracite grey (RAL 7016)",
  cream: "cream", oak: "golden oak woodgrain", rosewood: "rosewood woodgrain", chartwell: "Chartwell green",
};
const STYLES = {
  keep:     { label: "Keep current style", words: "in the same window style and layout as now" },
  casement: { label: "Modern casement",    words: "as modern flat-profile casement windows" },
  flush:    { label: "Flush sash",         words: "as flush sash windows with slim, flat, timber-look frames" },
  georgian: { label: "Georgian bars",      words: "as casement windows with Georgian bars dividing each pane into small squares" },
};

function buildPrompt({ colour, style, doorColour }) {
  const c = COLOUR_WORDS[colour] || "anthracite grey";
  const s = (STYLES[style] || STYLES.keep).words;
  let p = `Replace every window on this house with new ${c} uPVC windows ${s}. Change only the window frames${doorColour ? " and the front door" : ""}.`;
  if (doorColour) p += ` Make the front door a ${C.DOOR_COLOURS[doorColour].label.toLowerCase()} composite door.`;
  p += " Keep the brickwork, roof, garden, sky, lighting, camera angle and everything else exactly the same. Photorealistic.";
  return p;
}

async function run({ accountId, imageDataUrl, colour, style, doorColour }) {
  const m = /^data:(image\/(png|jpe?g|webp));base64,(.+)$/i.exec(imageDataUrl || "");
  if (!m) throw new Error("Please upload a JPG, PNG or WebP photo.");
  const buf = Buffer.from(m[3], "base64");
  if (buf.length > 8 * 1024 * 1024) throw new Error("That photo is too large. Please use one under 8 MB.");
  const used = D.countVisualisationsThisMonth(accountId);
  if (used >= PRO_ALLOWANCE) throw new Error(`This month's ${PRO_ALLOWANCE} visualisations have been used.`);

  const ext = m[2].toLowerCase().replace("jpeg", "jpg");
  const stamp = Date.now();
  const beforeFile = `before-${accountId}-${stamp}.${ext}`;
  fs.writeFileSync(path.join(DIR, beforeFile), buf);
  const prompt = buildPrompt({ colour, style, doorColour });
  const id = D.addVisualisation({ account_id: accountId, colour, style, prompt, before_file: beforeFile, status: "running" });

  if (!process.env.REPLICATE_API_TOKEN) {
    D.updateVisualisation(id, { status: "error", error: "Visualiser not connected yet (REPLICATE_API_TOKEN missing)" });
    throw new Error("The visualiser isn't connected yet. Add your Replicate API token in the app settings to switch it on.");
  }
  try {
    const headers = { authorization: `Bearer ${process.env.REPLICATE_API_TOKEN}`, "content-type": "application/json", prefer: "wait=60" };
    let res = await fetch(`https://api.replicate.com/v1/models/${MODEL()}/predictions`, {
      method: "POST", headers,
      body: JSON.stringify({ input: { prompt, [FIELD()]: imageDataUrl, output_format: "jpg", aspect_ratio: "match_input_image" } }),
    });
    let pred = await res.json();
    if (!res.ok) throw new Error(pred.detail || pred.title || `Replicate error ${res.status}`);
    const started = Date.now();
    while (["starting", "processing"].includes(pred.status) && Date.now() - started < 120000) {
      await new Promise(r => setTimeout(r, 2000));
      res = await fetch(pred.urls.get, { headers: { authorization: headers.authorization } });
      pred = await res.json();
    }
    if (pred.status !== "succeeded") throw new Error(pred.error || `Image generation ${pred.status || "failed"}`);
    const outUrl = Array.isArray(pred.output) ? pred.output[0] : pred.output;
    const img = Buffer.from(await (await fetch(outUrl)).arrayBuffer());
    const afterFile = `after-${accountId}-${stamp}.jpg`;
    fs.writeFileSync(path.join(DIR, afterFile), img);
    D.updateVisualisation(id, { after_file: afterFile, status: "done" });
    return { id, before: `/vis/${beforeFile}`, after: `/vis/${afterFile}`, used: used + 1, allowance: PRO_ALLOWANCE };
  } catch (e) {
    D.updateVisualisation(id, { status: "error", error: e.message });
    throw e;
  }
}

module.exports = { run, STYLES, COLOUR_WORDS, PRO_ALLOWANCE, DIR, buildPrompt };
