import type { Language } from "../../shared/config.ts";

// Keep prerelease history newest first. Every player-facing change needs both languages.
export const releases: readonly [
  version: string,
  enTitle: string,
  en: string,
  hrTitle: string,
  hr: string,
][] = [
  [
    "0.9.4.3",
    "Player stride",
    "Walking now has a lower bounce, earlier foot lift and a rolling boot motion. Movement speed stays the same.",
    "Korak igrača",
    "Pri hodu se tijelo manje njiše, stopala se ranije podižu, a čizme se naginju tijekom koraka. Brzina kretanja ostaje ista.",
  ],
  [
    "0.9.4.2",
    "Movement and FPS limit",
    "Walking uses new foot placement. Choose an FPS limit in Settings. Kill chains appear higher and the red damage flash fades over half a second.",
    "Kretanje i ograničenje FPS-a",
    "Poboljšan je položaj stopala pri hodu. U postavkama možeš ograničiti FPS. Nizovi ubojstava prikazuju se više na zaslonu, a crveni bljesak nakon pogotka blijedi pola sekunde.",
  ],
  [
    "0.9.4.1",
    "Loot label performance",
    "Loot labels take less work to position as you move or turn. Power-up timers and kill-chain rewards update more efficiently.",
    "Prikaz oznaka plijena",
    "Prikaz oznaka plijena pri kretanju i okretanju manje opterećuje procesor. Preostalo vrijeme pojačanja i nagrade za nizove ubojstava ažuriraju se učinkovitije.",
  ],
  [
    "0.9.4",
    "Loot, power-ups and kill chains",
    "Collect 14 kinds of loot, including seven personal power-ups. Chain kills within four seconds, or six after a sniper kill, to earn extra cash and hear WARLORD. Breaks last a minute and wait for shoppers. Use Q and E to change tabs.",
    "Plijen, pojačanja i nizovi ubojstava",
    "Skupljaj 14 vrsta plijena, uključujući sedam osobnih pojačanja. Poveži ubojstva u četiri sekunde ili šest nakon ubojstva snajperom za dodatnu zaradu i najave WARLORD-a. Stanka traje minutu i čeka završetak kupnje. Kartice mijenjaj tipkama Q i E.",
  ],
  [
    "0.9.3.1",
    "New announcer voice",
    "Hear VoiceBosch call out your first kill, headshots, kill streaks, wave victories and final defeat. A deep impact and rising sound warn you when a boss arrives.",
    "Novi glas najavljivača",
    "VoiceBosch najavljuje tvoje prvo ubojstvo, pogotke u glavu, nizove ubojstava, pobjede na kraju vala i konačni poraz. Dubok udarac i sve viši ton upozoravaju na dolazak bossa.",
  ],
  [
    "0.9.3",
    "Darker nights and new sounds",
    "Press F to light the path through the forest at night. Listen for nearby infected, distinct gunshots and reloads, and English radio calls for kill streaks and boss waves.",
    "Tamnije noći i novi zvukovi",
    "Pritisni F i osvijetli put kroz šumu noću. Osluškuj zaražene u blizini, prepoznaj oružje po pucnju i punjenju te poslušaj radijske najave na engleskom za nizove ubojstava i valove s bossom.",
  ],
  [
    "0.9.2",
    "Smoother steps and faster pistol",
    "Footwork follows your actual movement. The pistol fires and reloads faster. Enemies have less health, but Hard and Nightmare hits hurt more. Look for red screen edges on impact and an outline around the last enemy. In solo play your survivor falls before Game Over. Local hosts can open Admin Area from pause.",
    "Prirodniji koraci i brži pištolj",
    "Koraci prate tvoje kretanje. Pištolj brže puca i puni se. Neprijatelji imaju manje zdravlja, ali na Hard i Nightmare udaraju jače. Crveni rubovi označavaju primljenu štetu, a obris otkriva posljednjeg neprijatelja. U solo igri vidiš pad lika prije kraja igre. Lokalni domaćin može otvoriti Admin Area u pauzi.",
  ],
  [
    "0.9.1",
    "More reliable saves",
    "Manual saves now keep purchases and money transfers even if you pause immediately. Large hordes also take less time to find their way around the cabin.",
    "Pouzdanije spremanje",
    "Ručno spremanje sada bilježi kupnje i prijenose novca čak i ako odmah pauziraš igru. Velike skupine neprijatelja brže pronalaze put oko kolibe.",
  ],
  [
    "0.9.1-alpha.3",
    "A wider forest",
    "Explore a larger forest and a three-room cabin. Look for the teal shop ring. Larger hordes, new sounds and hit effects, kill streaks and a last-enemy marker arrive together. Gameplay is now in English.",
    "Proširena šuma",
    "Istraži veću šumu i kolibu s tri prostorije. Tirkizni krug označava trgovinu. Čekaju te veće horde, novi zvukovi i efekti pogodaka, nizovi eliminacija i oznaka posljednjeg neprijatelja. Sučelje u igri sada je na engleskom.",
  ],
  [
    "0.9.1-alpha.2",
    "Build your arsenal",
    "Keep purchased weapons and their ammunition. Unlock a second upgrade tier, buy supplies in bulk and try the revised opening economy.",
    "Proširi arsenal",
    "Kupljeno oružje ostaje tvoje sa zasebnim zalihama streljiva. Otključaj drugu razinu nadogradnji i kupuj više zaliha odjednom. Promijenjene su i početne cijene.",
  ],
  [
    "0.9.1-alpha.1.1",
    "Back together",
    "Continue a saved CO-OP game with the same partner. Rejoin your seat after a connection loss and hold E for four seconds to revive.",
    "Ponovno zajedno",
    "Nastavi spremljenu CO-OP igru s istim suigračem. Vrati se nakon prekida veze i drži E četiri sekunde za oživljavanje.",
  ],
  [
    "0.9.1-alpha.1",
    "Move and aim",
    "Crouch, manage stamina and control recoil. Turn on the performance display in Settings.",
    "Kretanje i ciljanje",
    "Čučni, prati izdržljivost i kontroliraj trzaj. U postavkama uključi prikaz performansi.",
  ],
  [
    "0.9.0",
    "Forest soundscape",
    "Hear nearby threats and adjust the music, weapons and forest sounds separately.",
    "Zvukovi šume",
    "Slušaj prijetnje u blizini i zasebno prilagodi glasnoću glazbe, oružja i šume.",
  ],
  [
    "0.9.0-alpha.1",
    "After dark",
    "New forest scenery, characters, lighting and graphics presets.",
    "Nakon sumraka",
    "Novi krajolik, likovi, osvjetljenje i grafičke postavke.",
  ],
  [
    "0.6.0",
    "Save and return",
    "Continue solo runs from a completed wave, review records or watch another player.",
    "Spremi i nastavi",
    "Nastavi samostalnu igru nakon završenog vala, pregledaj rezultate ili promatraj drugog igrača.",
  ],
  [
    "0.5.0",
    "Field gear",
    "Add upgrades, throw grenades and collect supplies from fallen enemies.",
    "Oprema",
    "Nadogradi opremu, bacaj granate i prikupljaj zalihe od poraženih neprijatelja.",
  ],
  [
    "0.5.0-alpha.1",
    "Cabin store",
    "Spend rewards on weapons and supplies or share funds with a teammate.",
    "Trgovina u kolibi",
    "Potroši nagrade na oružje i zalihe ili podijeli novac sa suigračem.",
  ],
  [
    "0.4.0",
    "Special enemies",
    "Face bosses, choose a difficulty and revive downed teammates.",
    "Posebni neprijatelji",
    "Suoči se sa šefovima, odaberi težinu i oživi suigrača.",
  ],
  [
    "0.4.0-alpha.2",
    "Hold the line",
    "Survive endless waves of walkers with breaks between attacks.",
    "Obrana",
    "Preživi beskrajne valove neprijatelja uz predah između napada.",
  ],
  [
    "0.4.0-alpha.1",
    "First shots",
    "Aim the pistol and land headshots.",
    "Prvi pucnji",
    "Ciljaj pištoljem i pogodi metu u glavu.",
  ],
  [
    "0.3.0",
    "Together",
    "Invite a second player to a shared lobby and explore together.",
    "Zajedno",
    "Pridruži se drugom igraču u predvorju i istražujte zajedno.",
  ],
  [
    "0.2.0",
    "First steps",
    "Explore the clearing with a shoulder camera.",
    "Prvi koraci",
    "Istraži čistinu s kamerom iznad ramena.",
  ],
  [
    "0.1.0",
    "The Forest Cabin",
    "First look at the cabin and the bilingual menu.",
    "The Forest Cabin",
    "Prvi pogled na kolibu i dvojezični izbornik.",
  ],
];
export function historyList(language: Language) {
  return releases.map(([version, title, body, naslov, tekst]) => {
    const entry = document.createElement("article"),
      number = document.createElement("b"),
      heading = document.createElement("h3"),
      copy = document.createElement("p");
    number.textContent = version;
    heading.textContent = language === "hr" ? naslov : title;
    copy.textContent = language === "hr" ? tekst : body;
    entry.append(number, heading, copy);
    return entry;
  });
}
