/* Event information shown in the employee app when the admin switches on
   "Show programme, corners and floor plan". EDIT THIS FILE with the real content.
   Texts are { en, nl }. All values below are PLACEHOLDERS. */
window.EP_CONTENT = {
  /* Put your real floor plan image in the repo (e.g. img/floorplan.png) and set the path here.
     Leave empty to show the simple schematic drawing instead. */
  floorplanImage: "",
  /* Date of the event as YYYY-MM-DD, so the programme knows when "now" is. Leave empty to compare the time of day only. */
  date: "",
  /* Programme items (24h times). "end" is optional: it defaults to the start of the next item.
     Each employee also gets their OWN Be-One visit in this list (from the slot assigned to them),
     so do not list the Be-One rounds here. */
  programme: [
    { start: "18:30", end: "19:00", title: { en: "Doors open and welcome drink", nl: "Opening en welkom" } },
    { start: "19:00", end: "19:35", title: { en: "Strategy Briefing", nl: "Strategy Briefing" } },
    { start: "22:00", end: "23:00", title: { en: "Closing and drinks", nl: "Afsluiter en drankje" } }
  ],
  corners: {
    fleet: { en: "Discover the fleet of the future.", nl: "Ontdek het wagenpark van de toekomst." },
    media: { en: "Content, stories and what is coming up.", nl: "Inspiratie, verhalen en een vooruitblik op wat komt." },
    matchpoint: { en: "Meet your Energy Twin and set your goals.", nl: "Ontmoet je Energy Twin en zet je doelen." },
    wellbeing: { en: "Recharge and take a moment for yourself.", nl: "Laad op en neem even tijd voor jezelf." },
    kubx: { en: "What motivates you? Find out here.", nl: "Wat motiveert jou? Ontdek het hier." }
  }
};
