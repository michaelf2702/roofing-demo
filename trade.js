/* ============================================================================
   TRADE SETTINGS: everything that makes this copy of the app a ROOFING app.
   The rest of the code reads from here, so a new trade = a new copy of this
   file (stages, wording, price list, survey, demo firm), not a rebuild.
   All prices below are DEMO prices for showing the app. Each firm sets its own
   in Price list.
   ========================================================================== */
const TRADE = {
  key: "roofing",
  product: "Zeloslux Roofing",
  workers: "Roofers",
  worker: "Roofer",
  jobWord: "job",
  brand: { colour: "#1f3a4d", accent: "#e0662b", ink: "#ffffff" },

  /* demo firm: fictional, clearly a demo */
  company: {
    name: "Summit Roofing (demo)", contact: "Dan Hughes", address: "Unit 4, Example Business Park, Preston PR1 0AA",
    phone: "01524 000000", mobile: "07700 900000", email: "quotes@summitroofing.example", website: "summitroofing.example",
    companyNo: "", vatNo: "", scheme: "", guarantee: "10 year workmanship guarantee on full re-roofs, 12 months on repairs",
    leadTime: "Usually 2–4 weeks, weather permitting", validDays: "30", paymentTerms: "25% deposit to book. Balance on completion.",
    merchantName: "Northern Roofing Supplies (demo)", merchantEmail: "", depositValue: 25,
    bankName: "Summit Roofing (demo)", sortCode: "00-00-00", accountNo: "12345678"
  },
  team: [["Dan", "Owner"], ["Sarah", "Office"], ["Lee", "Roofer"], ["Josh", "Roofer"], ["Kyle", "Roofer"]],

  /* pipeline: the keys stay the same in every trade, only the words change */
  stages: {
    enquiry: "Enquiry", appointment: "Survey & measure", quoted: "Quoted", fu1: "Follow up 1", fu2: "Follow up 2", fu3: "Follow up 3", on_hold: "On hold",
    survey: "Pre-start check", order: "Materials ordered", in_stock: "Scaffold & skip booked", date_confirmed: "Job booked", completed: "Completed", snags: "Snags",
    invoice: "Invoice", check_payment: "Check payment", payment_plan: "Payment plan", complete: "Complete"
  },
  boards: { prospects: "Enquiries & quotes", install: "Jobs", payment: "Payment", other: "Subcontract" },
  interests: ["Re-roof (tiles)", "Re-roof (slate)", "Flat roof", "Roof repair", "Chimney", "Roofline", "Guttering", "Lead work", "Velux / roof windows", "Insurance work", "Other"],
  sources: ["Website", "Website form", "Facebook", "Instagram", "Google", "Checkatrade", "MyBuilder", "Rated People", "Referral", "Repeat customer", "Phone call", "Leaflet", "Van signage"],
  calendar: { appointment: "Survey & measure", survey: "Pre-start check", fitting: "Roofing job", snag: "Snag / callback", followup: "Follow up visit", custom: "Other" },

  /* the quote builder */
  sections: [["prelims", "Access & site"], ["strip", "Strip & prepare"], ["cover", "Roof covering"], ["ridge", "Ridge, hips & verges"], ["flat", "Flat roofing"], ["lead", "Lead work & flashings"], ["chimney", "Chimney"], ["roofline", "Roofline & guttering"], ["windows", "Roof windows"], ["repair", "Repairs"], ["extra", "Extras"]],
  units: { m2: "m²", m: "m", each: "each", day: "day", item: "item" },
  /** price list: cost = what it costs you (materials + labour), rate = what you charge, both ex VAT. DEMO figures. */
  priceList: [
    ["scaffold_house", "prelims", "Scaffold: front or back elevation (erect, hire, strike)", "item", 520, 750, false],
    ["scaffold_chimney", "prelims", "Chimney scaffold", "item", 280, 420, false],
    ["edge_protection", "prelims", "Edge protection / tower", "item", 160, 260, false],
    ["skip", "prelims", "Skip (8 yard) and waste disposal", "each", 290, 360, false],
    ["protection", "prelims", "Protect property, conservatory and garden", "item", 30, 80, false],
    ["strip_tiles", "strip", "Strip existing tiles, felt and battens, dispose", "m2", 9, 16, false],
    ["strip_flat", "strip", "Strip existing flat roof covering, dispose", "m2", 8, 14, false],
    ["felt", "cover", "Breathable roofing membrane", "m2", 3.2, 6, true],
    ["battens", "cover", "Treated roofing battens (25x50, BS5534)", "m2", 3.5, 6, true],
    ["tiles_concrete", "cover", "Concrete interlocking tiles, laid and nailed", "m2", 24, 42, true],
    ["tiles_clay", "cover", "Clay plain tiles, laid and nailed", "m2", 46, 78, true],
    ["slate_natural", "cover", "Natural Spanish slate, laid and nailed", "m2", 44, 75, true],
    ["slate_fibre", "cover", "Fibre cement slate, laid and nailed", "m2", 28, 48, true],
    ["dry_ridge", "ridge", "Dry ridge system with ridge tiles", "m", 22, 38, true],
    ["dry_hip", "ridge", "Dry hip system with hip tiles", "m", 24, 40, true],
    ["dry_verge", "ridge", "Dry verge system", "m", 12, 22, true],
    ["eaves_vent", "ridge", "Eaves ventilation and protection", "m", 6, 12, true],
    ["flat_deck", "flat", "18mm OSB3 deck boards", "m2", 9, 16, true],
    ["flat_epdm", "flat", "EPDM rubber membrane, bonded", "m2", 18, 36, true],
    ["flat_grp", "flat", "GRP fibreglass roof", "m2", 26, 52, true],
    ["flat_felt", "flat", "Torch-on felt, 3 layer system", "m2", 20, 40, true],
    ["flat_insulation", "flat", "PIR insulation board (warm roof)", "m2", 16, 28, true],
    ["flat_trims", "flat", "Edge trims and drip", "m", 7, 14, true],
    ["lead_flashing", "lead", "Code 4 lead flashing, stepped / cover", "m", 28, 55, true],
    ["lead_valley", "lead", "Lead valley, code 5", "m", 38, 70, true],
    ["chimney_repoint", "chimney", "Repoint chimney stack", "item", 180, 380, false],
    ["chimney_flaunch", "chimney", "Re-flaunch chimney", "item", 90, 180, false],
    ["chimney_cowl", "chimney", "Supply and fit cowl / bird guard", "each", 35, 85, true],
    ["chimney_remove", "chimney", "Take down chimney below roof line, tile over", "item", 650, 1100, false],
    ["fascia", "roofline", "uPVC fascia board, white", "m", 14, 28, true],
    ["soffit", "roofline", "uPVC soffit with vents", "m", 10, 22, true],
    ["bargeboard", "roofline", "uPVC bargeboard", "m", 14, 28, true],
    ["gutter", "roofline", "uPVC guttering with brackets", "m", 8, 18, true],
    ["downpipe", "roofline", "Downpipe with fittings", "each", 30, 65, true],
    ["velux", "windows", "Roof window (Velux style) with flashing kit", "each", 380, 720, true],
    ["tile_replace", "repair", "Replace slipped or broken tiles", "each", 6, 25, true],
    ["ridge_repoint", "repair", "Re-bed and repoint ridge tiles", "m", 12, 30, false],
    ["valley_repair", "repair", "Repair valley", "m", 25, 55, false],
    ["gutter_clean", "repair", "Clear gutters and downpipes", "item", 25, 85, false],
    ["labour_day", "extra", "Labour day (two roofers)", "day", 280, 450, false],
    ["insulation_loft", "extra", "Loft insulation top-up 270mm", "m2", 4, 9, true]
  ],
  /** job types the builder offers: which lines it fills in and how it measures them */
  jobs: {
    reroof_tiles: { label: "Re-roof: concrete tiles", kind: "pitched", lines: ["scaffold_house", "skip", "protection", "strip_tiles", "felt", "battens", "tiles_concrete", "dry_ridge", "dry_hip", "dry_verge", "eaves_vent"] },
    reroof_slate: { label: "Re-roof: natural slate", kind: "pitched", lines: ["scaffold_house", "skip", "protection", "strip_tiles", "felt", "battens", "slate_natural", "dry_ridge", "dry_hip", "dry_verge", "eaves_vent"] },
    flat_epdm: { label: "Flat roof: EPDM rubber", kind: "flat", lines: ["edge_protection", "skip", "strip_flat", "flat_deck", "flat_epdm", "flat_trims"] },
    flat_grp: { label: "Flat roof: GRP fibreglass", kind: "flat", lines: ["edge_protection", "skip", "strip_flat", "flat_deck", "flat_grp", "flat_trims"] },
    flat_felt: { label: "Flat roof: torch-on felt", kind: "flat", lines: ["edge_protection", "skip", "strip_flat", "flat_deck", "flat_felt", "flat_trims"] },
    roofline: { label: "Roofline & guttering", kind: "roofline", lines: ["scaffold_house", "fascia", "soffit", "gutter", "downpipe"] },
    chimney: { label: "Chimney work", kind: "item", lines: ["scaffold_chimney", "chimney_repoint", "chimney_flaunch", "lead_flashing"] },
    repair: { label: "Roof repair", kind: "item", lines: ["edge_protection", "tile_replace", "ridge_repoint"] },
    custom: { label: "Build your own", kind: "item", lines: [] }
  },
  /* pre-start check (survey form A–D) */
  survey: {
    title: "Pre-start check",
    b: [["roofType", "Roof type and covering", "e.g. Gable, concrete interlocking tiles"], ["pitch", "Pitch and condition", "e.g. 35°, sagging rear slope"], ["access", "Access and scaffold", "e.g. Scaffold front and back, side gate 900mm"],
      ["neighbours", "Neighbours, parking and skip", "e.g. Skip on drive, tell no. 14"], ["internal", "Loft / inside checks", "e.g. Loft boarded, cover belongings"], ["extra", "Anything extra found", "e.g. Rotten fascia rear"]],
    materials: ["Scaffold", "Skip", "Tiles / slates", "Membrane and battens", "Ridge / verge kits", "Lead", "Roofline", "Roof ladder and tools"]
  },
  /* customer emails (the firm can change them in Settings) */
  emails: {
    fu1: { label: "Follow up 1", subject: "Your roofing quote from {company}", body: "Hi {first_name},\n\nJust checking you received our quote for the work at {address}. The total comes to {price}, including scaffold and taking everything away.\n\nHappy to answer any questions or pop round again if that helps.\n\nThanks,\n{sender}\n{company} · {company_phone}" },
    fu2: { label: "Follow up 2", subject: "Any questions about your roof?", body: "Hi {first_name},\n\nI wanted to see if you'd had a chance to look over your quote ({price}). If you'd like to see tile or slate samples, or talk through the options, just reply and I'll sort it.\n\nKind regards,\n{sender}\n{company}" },
    fu3: { label: "Follow up 3", subject: "Shall we get you in the diary?", body: "Hi {first_name},\n\nOur diary is filling up for the next few weeks. If you'd like to go ahead, reply to this email and we'll book you in, weather permitting. If now isn't the right time, no problem at all, just let me know.\n\nThanks again,\n{sender}\n{company}" },
    order: { label: "Update: materials ordered", subject: "Your materials are ordered", body: "Hi {first_name},\n\nGood news: we've ordered the materials for your roof. We'll be in touch to confirm the start date and when the scaffold goes up.\n\n{company}" },
    date: { label: "Update: start date confirmed", subject: "Your roofing start date: {fit_date}", body: "Hi {first_name},\n\nWe're booked to start on {fit_date}, weather permitting. The team will arrive between 8 and 9am. Please keep the drive clear for the skip and move anything fragile away from the walls and the loft.\n\nSee you then,\n{company}" },
    fitted: { label: "Update: job done", subject: "Your roof is finished", body: "Hi {first_name},\n\nThanks for having us. The work on your roof is finished and the site is cleared. If anything isn't quite right, just reply to this email and we'll come back and sort it.\n\n{company}" },
    complete: { label: "Thank you + review request", subject: "Thank you from {company}", body: "Hi {first_name},\n\nThank you for choosing {company}. We hope you're happy with your new roof.\n\nIf you have a minute, a quick Google review would mean a lot to a local business like ours:\n{review_link}\n\nThanks again,\n{sender}" }
  },
  /* words the app swaps in on screen for this trade */
  words: [["Fitters", "Roofers"], ["fitters", "roofers"], ["Fitter", "Roofer"], ["fitter", "roofer"], ["Fitting day", "Job day"], ["fitting day", "job day"], ["Fitting date", "Start date"], ["fitting date", "start date"], ["Book fitting", "Book the job"], ["Fittings", "Jobs"], ["fittings", "jobs"], ["Fitting", "Job"], ["fitting", "job"], ["Fitted", "Done"], ["Installation", "Job"], ["installation", "job"], ["Supplier order", "Materials order"], ["supplier order", "materials order"], ["Supplier quote", "Quote"], ["supplier quote", "quote"]],
  certificate: { label: "Guarantee & certificate", hint: "Upload the workmanship guarantee, and any building control or scheme certificate for the job." }
};
module.exports = TRADE;
