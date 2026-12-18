/* Dutch / English texts for the employee app. */
(function (root) {
  var D = {
    en: {
      loginTitle: "Welcome", loginText: "Open your personal link, or type your personal code.",
      codePlaceholder: "Your code", open: "Open", invalidCode: "That code was not recognised. Check your link or code.",
      hello: "Hi {name}", yourGroup: "Your group", ticketTitle: "Your ticket", ticketText: "Show this QR code at the door on the night. Turn up your screen brightness.", todo: "To fill in", soon: "Coming soon",
      lockedMatch: "Choose your Be-One time first. Then the Energy Twin questions open.", lockedBtn: "Choose Be-One time first", visitFirst: "Choose your Be-One time first.",
      cardMatchTitle: "Find your Energy Twin", cardMatchText: "Answer five short questions and we pair you with a colleague who shares your energy.",
      cardVisitTitle: "Choose your Be-One visit", cardVisitText: "Rank the three time slots from most to least convenient.",
      statusTodo: "To do", statusDone: "Done", statusClosed: "Closed",
      start: "Start", edit: "Edit", choose: "Choose time", change: "Change",
      soonMatch: "Your Energy Twin", soonMatchText: "Appears here once the matching is done.",
      soonVisit: "Your Be-One visit", soonVisitText: "Your time slot appears here once it is confirmed.",
      progNow: "Happening now", progNext: "Up next", progDone: "Done", progNothing: "Nothing is scheduled right now.", progVisit: "Your Be-One visit", progVisitPending: "Your own Be-One visit appears here once the times are published.", progLive: "Updates live.", infoTitle: "The evening", infoText: "Programme, corners and floor plan.", progTitle: "Programme", cornersTitle: "Corners & floor plan", floorTitle: "Floor plan", floorNote: "Schematic overview. Exact layout may differ.", entrance: "Entrance", beoneArea: "Be-One", soonProgramme: "Programme", soonProgrammeText: "The timetable of the evening.",
      soonCorners: "Corners & floor plan", soonCornersText: "Discover what is waiting for you on the night.",
      navHome: "Home", navMatch: "Match", navVisit: "Be-One", navProgramme: "Programme", navCorners: "Corners",
      matchTitle: "Energy Twin", matchIntro: "Five short questions, one for each corner of the night. We use your answers to pair you with a colleague.",
      questionOf: "Question {n} of {total}", pickAll: "Pick all that apply.", back: "Back", next: "Next", cancel: "Cancel",
      send: "Send my answers", saving: "Saving…",
      thanks: "Thanks, your answers are in", thanksText: "You will see your Energy Twin here as soon as the matching is done.",
      editAnswers: "Edit my answers", closedMatch: "The form is closed.",
      yourMatch: "Your Energy Twin", yourMatches: "Your Energy Twins", inCommon: "What you have in common",
      viewLinkedIn: "LinkedIn", pushTitle: "Notifications", pushText: "Get a nudge when it is time to go to Be-One, and a reminder on the evening itself.", pushBtn: "Turn on notifications", pushOn: "Notifications are on. You will get a message when it is time for your visit.", pushInstall: "On iPhone this only works if you first add the app to your home screen: tap Share, then Add to Home Screen. Open the app from there and turn on notifications.", pushDenied: "Notifications are blocked. Turn them on in your phone or browser settings.", pushDone: "Notifications are on.", pushErr: "That did not work. Please try again later.", speakapBtn: "Send your Energy Twin a message", spkIntro: "Your mail app opens with a message to your Energy Twin. Add your own note if you like.", spkPlaceholder: "Optional: your own note", spkSend: "Open mail", spkSent: "Your mail app is open. Send the message from there.", spkCopy: "Copy the message", spkCopied: "Message copied. Paste it in any app.", spkCopyErr: "Copying did not work. Select the text yourself.", spkAddr: "Does it not open? Write to:", mailSubject: "Your Energy Twin for Be-One", spkLimit: "You already sent enough messages to this colleague.", spkErr: "The message could not be sent. Please try again later.", noMatch: "We are still finding your match. Check back soon.",
      noAnswers: "You did not fill in the form, so there is no Energy Twin for you.",
      visitTitle: "Be-One visit", visitIntro: "Rank the time slots from most to least convenient. We do our best to give everyone their first choice.",
      option: "Option {n}", rankLabel: "Rank", saveVisit: "Save my choice", savedVisit: "Your choice is saved.",
      yourVisit: "Your Be-One visit", yourSlot: "Your time slot", closedVisit: "Choosing is closed.", dragHint: "Drag to reorder, or use the number.",
      visitPending: "We are still assigning time slots. Yours will appear here.",
      error: "Something went wrong. Please try again.", closedError: "This form has just been closed.",
      demoTitle: "Demo controls", demoMatch: "Show Energy Twin result", demoVisit: "Show Be-One time slot", demoReset: "Reset demo data", demoBanner: "Demo mode: sample data, nothing is saved to a server."
    },
    nl: {
      loginTitle: "Welkom", loginText: "Open je persoonlijke link of typ je persoonlijke code.",
      codePlaceholder: "Je code", open: "Openen", invalidCode: "Die code werd niet herkend. Controleer je link of code.",
      hello: "Dag {name}", yourGroup: "Jouw groep", ticketTitle: "Jouw ticket", ticketText: "Toon deze QR-code aan de inkom op de avond zelf. Zet je schermhelderheid hoog.", todo: "Invullen", soon: "Binnenkort",
      lockedMatch: "Kies eerst je bezoekmoment. Beantwoord daarna de Energy Twin-vragen.", lockedBtn: "Kies eerst je bezoekmoment", visitFirst: "Kies eerst je bezoekmoment",
      cardMatchTitle: "Vind je Energy Twin", cardMatchText: "Beantwoord vijf korte vragen. Wij koppelen je aan een collega met dezelfde energie!",
      cardVisitTitle: "Kies je bezoekmoment", cardVisitText: "Rangschik de drie tijdsloten van meest naar minst geschikt.",
      statusTodo: "Te doen", statusDone: "Klaar", statusClosed: "Gesloten",
      start: "Start", edit: "Aanpassen", choose: "Kies tijdstip", change: "Wijzigen",
      soonMatch: "Jouw Energy Twin", soonMatchText: "Verschijnt hier zodra de matching klaar is.",
      soonVisit: "Jouw Be-One-bezoek", soonVisitText: "Je tijdslot verschijnt hier zodra het bevestigd is.",
      progNow: "Nu bezig", progNext: "Straks", progDone: "Afgelopen", progNothing: "Er staat op dit moment niets gepland.", progVisit: "Jouw Be-One-bezoek", progVisitPending: "Jouw eigen Be-One-bezoek verschijnt hier zodra de tijden bekend zijn.", progLive: "Wordt live bijgewerkt.", infoTitle: "De avond", infoText: "Programma, corners en plattegrond.", progTitle: "Programma", cornersTitle: "Corners & plattegrond", floorTitle: "Plattegrond", floorNote: "Schematisch overzicht. De exacte indeling kan afwijken.", entrance: "Ingang", beoneArea: "Be-One", soonProgramme: "Programma", soonProgrammeText: "Het programma van de avond.",
      soonCorners: "Corners & plattegrond", soonCornersText: "Zo ziet de avond eruit.",
      navHome: "Home", navMatch: "Match", navVisit: "Be-One", navProgramme: "Programma", navCorners: "Corners",
      matchTitle: "Energy Twin", matchIntro: "Beantwoord vijf korte vragen, telkens over een andere corner. Op basis van je antwoorden matchen we je met een collega!",
      questionOf: "Vraag {n} van {total}", pickAll: "Selecteer alles wat op jou van toepassing is", back: "Terug", next: "Volgende", cancel: "Annuleren",
      send: "Antwoorden versturen", saving: "Bezig met opslaan…",
      thanks: "Bedankt, je antwoorden zijn verstuurd!", thanksText: "Zodra de matching klaar is, zie je hier je Energy Twin.",
      editAnswers: "Mijn antwoorden aanpassen", closedMatch: "Het formulier is gesloten.",
      yourMatch: "Jouw Energy Twin", yourMatches: "Jouw Energy Twins", inCommon: "Jullie raakpunten.",
      viewLinkedIn: "LinkedIn", pushTitle: "Meldingen", pushText: "Krijg een seintje als het tijd is om naar Be-One te gaan, en een herinnering voor de avond zelf.", pushBtn: "Zet meldingen aan", pushOn: "Meldingen staan aan. Je krijgt een bericht als het tijd is voor jouw bezoek.", pushInstall: "Op iPhone werkt dit alleen als je de app eerst op je beginscherm zet: tik op Deel en dan op Zet op beginscherm. Open de app daar en zet dan meldingen aan.", pushDenied: "Meldingen zijn geblokkeerd. Zet ze aan in de instellingen van je telefoon of browser.", pushDone: "Meldingen staan aan.", pushErr: "Dat lukte niet. Probeer het later opnieuw.", speakapBtn: "Stuur je Energy Twin een bericht", spkIntro: "Je mailapp opent met een bericht aan je Energy Twin. Voeg zelf nog een boodschap toe als je wil.", spkPlaceholder: "Optioneel: je eigen boodschap", spkSend: "Open mail", spkSent: "Je mailapp is geopend. Verstuur het bericht daar.", spkCopy: "Kopieer het bericht", spkCopied: "Bericht gekopieerd. Plak het in een app naar keuze.", spkCopyErr: "Kopiëren lukte niet. Selecteer de tekst zelf.", spkAddr: "Lukt het niet? Mail naar:", mailSubject: "Je Energy Twin voor Be-One", spkLimit: "Je hebt al genoeg berichten naar deze collega gestuurd.", spkErr: "Het bericht kon niet verstuurd worden. Probeer het later opnieuw.", noMatch: "We zijn je match nog aan het zoeken. Kom straks nog eens terug.",
      noAnswers: "Je hebt het formulier niet ingevuld, dus we hebben geen Energy Twin kunnen vinden voor jou.",
      visitTitle: "Be-One-bezoek", visitIntro: "Rangschik de tijdsloten van meest naar minst geschikt. We doen ons best om het werfbezoek in het tijdslot van jouw voorkeur in te plannen.",
      option: "Voorkeur {n}", rankLabel: "Rang", saveVisit: "Mijn keuze opslaan", savedVisit: "Je keuze is opgeslagen.",
      yourVisit: "Jouw Be-One-bezoek", yourSlot: "Jouw tijdslot", closedVisit: "Kiezen is niet meer mogelijk.", dragHint: "Sleep om te ordenen of gebruik het cijfer.",
      visitPending: "Je tijdslot wordt nog bepaald. Zodra het vastligt, vind je het hier!",
      error: "Er ging iets mis. Probeer het opnieuw.", closedError: "Dit formulier is net gesloten.",
      demoTitle: "Democontrole", demoMatch: "Toon Energy Twin-resultaat", demoVisit: "Toon Be-One-tijdslot", demoReset: "Demogegevens resetten", demoBanner: "Demomodus: voorbeeldgegevens, er wordt niets op een server bewaard."
    }
  };
  var lang = "nl";                      // the app is Dutch only
  root.I18N = {
    get lang() { return lang; },
    t: function (k, v) {
      var s = (D[lang] && D[lang][k]) || D.en[k] || k;
      if (v) Object.keys(v).forEach(function (x) { s = s.replace("{" + x + "}", v[x]); });
      return s;
    },
    pick: function (o) { return o ? (o[lang] || o.en) : ""; }
  };
})(window);
