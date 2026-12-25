# Boyzzz Game Night

Střílečka v prohlížeči pro 1 až 8 hráčů. Jeden tým loví, druhý hraje za zvěř, která se brání, a v poločase se role vymění. Lovci mají zbraně, obchod a pickup Kachnomobil. Zvěř létá, skáče, kouše, krade úlovky z korby a převrací auto.

Nic se neinstaluje: hostitel založí lobby, pošle odkaz a hraje se. Hraje se na počítači s klávesnicí a myší.

Teď jsou ve hře mapy **Město** (ulice, střechy, parkoviště) a **Prales** (chrám, řeka, husté stromy) a jeden režim **Lovci proti zvěři**.

## Zvěř

| Zvíře | Životy (HP) | Útok | Schopnost (pravé tlačítko) | V čem vyniká |
|---|---|---|---|---|
| Kachna | 45 | Klovnutí | Bombička | létá a bombarduje shora, nic nevydrží |
| Králík | 60 | Hryz | Superskok | nejrychlejší, vyskočí i na střechu |
| Vlk | 115 | Kousnutí | Skok na kořist | skočí na lovce, nosí úlovky |
| Divočák | 190 | Kly | Beranění | odhodí všechno v cestě, i auto, nosí úlovky |
| Medvěd | 340 | Tlapa | Řev | pomalý tank, převrátí auto, řevem zpomalí lovce, nosí úlovky |

Po mapě běhá i divoká zvěř řízená počítačem: kachny a králíci utíkají, vlci, divočáci a medvědi se brání.

## Zbraně

| Kategorie | Zbraně (cena v obchodě) |
|---|---|
| Pistole | Kačenka 9 (zdarma, máš ji od začátku), Pouštní kvákal (350), Šerifův bubínek (450), Klovák auto (400) |
| Samopaly | Hadice 90 (600), Mlátička 10 (500) |
| Brokovnice | Dědova dvojka (450), Pumpička 8 (700), Sekáček na zelí (1400) |
| Pušky | Vodka 47 (1100), Tichošlápek (1100), Trojkvák (900) |
| Odstřelovačky | Myslivecká kulovnice (800), Slonobijka (2000), Krátkozraký ostrostřelec (1300) |
| Těžké | Rotačák (2600), Kachnomet (1500), Pan Kulomet (1800) |
| Speciální | Tichá kuše (650), Bleskovod (2300) |
| Výbušniny | Dynamit (250), Výbušné vejce (200), Kravinec s překvapením (300), Dort na dálku (400) |

## Ovládání

| Klávesa | Co dělá |
|---|---|
| W A S D | pohyb |
| Myš | rozhlížení |
| Mezerník | skok, u kachny vzlet |
| Shift | sprint |
| C | skluz / přikrčení |
| Q / E | náklon |
| V | kopanec |
| F | sebrat, nasednout, vystoupit, ukrást úlovek; podržením oživit parťáka nebo postavit auto na kola |
| T | zakvákat, za volantem klakson |
| X | za volantem přepnout kameru |
| Tab | tabulka |
| Enter | chat |
| Esc | menu |
| **Jen lovec** | |
| Levé tlačítko | střelba |
| Pravé tlačítko | míření, u Dortu na dálku odpálení |
| R | přebít |
| 1 až 5, kolečko | výběr zbraně: 1 pistole, 2 samopaly a brokovnice, 3 pušky a odstřelovačky, 4 těžké a speciální, 5 výbušniny |
| B | obchod |
| G | hodit úlovek |
| **Jen zvěř** | |
| Levé tlačítko | útok |
| Pravé tlačítko | schopnost |
| N | vybrat zvíře |

Po vyřazení přepínáš levým a pravým tlačítkem, koho sleduješ.

## Pravidla týmového režimu

- Zápas má dva poločasy. V prvním loví Oranžoví a Modří hrají za zvěř, ve druhém obráceně.
- Poločas má 3 kola po 2 minutách. Před každým kolem je 15 sekund přípravy: lovci nakupují, zvěř si vybírá druh a schovává se. Během přípravy se nedá zranit.
- **Lovec** má jeden život na kolo. Když padne, má ho parťák 15 sekund na to, aby ho oživil (držet F 3 sekundy).
- **Zvěř** má 5 životů na kolo, po 4 sekundách se vrací a může si vybrat jiný druh. Když zvíře (vlk, divočák, medvěd) úlovek nese 5 sekund, sežere ho a získá život.
- Po mrtvém zvířeti zůstane úlovek. Lovci ho dovezou nebo donesou k obchodu a prodají: peníze se rozdělí mezi lovce a tým dostane body.
- Týmové body se získávají jen za lov, takže rozhoduje, který tým loví líp: skolené zvíře hráče 2, prodaný úlovek hráče 3, prodaný divoký úlovek 1, vybití všech životů zvěře bonus 5. Za vyřazeného lovce dostane hráč za zvěř 2 osobní body do tabulky.
- Kolo končí vypršením času, vyřízením všech lovců, nebo když zvěři dojdou životy.
- Zbraně, peníze a vylepšení vydrží do konce poločasu. Lovci se můžou zranit i navzájem (50 %).
- Vyhrává tým s více body za oba poločasy.

Hostitel může v lobby změnit mapu, délku kola, počet kol za poločas a počet životů zvěře. Hra jde spustit i v jednom hráči na vyzkoušení.

## Hraní s kámoši přes internet (Render, zdarma)

Server stačí nasadit jednou a udělá to jeden člověk.

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/simipirek-arch/game-night)

1. Klikni na tlačítko **Deploy to Render**.
2. Přihlas se, nebo si založ účet (nejjednodušší je přes GitHub).
3. Pokud se Render zeptá na název (Blueprint Name), napiš třeba `game-night`.
4. Zkontroluj, že se vytvoří jedna služba `boyzzz-game-night` s plánem Free, a potvrď tlačítkem **Deploy Blueprint**.
5. Počkej, až bude služba ve stavu **Live**. Otevři ji a nahoře najdeš adresu končící na `.onrender.com`.
6. Otevři adresu, napiš přezdívku, klikni **Založit lobby** a pak **Zkopírovat odkaz pro kámoše**. Odkaz pošli do skupiny. Kámoši si můžou na úvodní stránce zadat i pětipísmenný kód.

Na co myslet u plánu zdarma:

- **Po 15 minutách bez provozu server usne.** Další otevření stránky ho probudí, trvá to asi minutu. Otevři si ho chvíli před hraním.
- Po uspání, restartu nebo novém nasazení **zmizí všechna lobby**. Založ nové a pošli nový odkaz.
- V ceně je **5 GB odchozích dat za měsíc**. Plná hra v 8 lidech spotřebuje zhruba 0,3 až 0,5 GB za hodinu, tedy to vyjde asi na 10 až 15 hodin hraní. Když data dojdou a účet nemá platební kartu, Render služby do konce měsíce zastaví. Spotřebu vidíš v Renderu.
- Server má jen 0,1 procesoru a 512 MB paměti a běží ve Frankfurtu.

Když ti vypadne spojení, máš 60 sekund na návrat na své místo (stačí obnovit stránku ve stejném panelu).

## Spuštění u sebe

Potřebuješ [Node.js](https://nodejs.org) 20.12 nebo novější (doporučená verze je 22).

```bash
npm install
npm run dev
```

Pak otevři <http://localhost:3000>. `npm run dev` sestaví klienta a spustí server; po úpravě kódu ho zastav (Ctrl+C) a spusť znovu. Jiný port nastavíš proměnnou `PORT`.

**Po místní síti (LAN):** server poslouchá na všech rozhraních. Zjisti si IP adresu počítače (`ipconfig` ve Windows, `ip addr` v Linuxu) a ostatní otevřou `http://TVOJE-IP:3000`. Ve Windows povol Node.js ve firewallu pro privátní sítě. Odkaz pro kámoše zkopíruj až ze stránky otevřené přes IP adresu, ne přes `localhost`.

Testy: `npm test`.

## Když se to seká

- **Windows:** Nastavení > Systém > Obrazovka > Grafika, přidej svůj prohlížeč a zvol **Vysoký výkon**. Pak prohlížeč úplně zavři a otevři znovu. Důležité hlavně u notebooků se dvěma grafikami.
- **Prohlížeč:** zapni hardwarovou akceleraci (v Chrome a Edge je v nastavení v části Systém). Ověřit to jde na `chrome://gpu` nebo `edge://gpu`.
- Notebook připoj do zásuvky.
- Ve hře v nastavení sniž kvalitu grafiky. Hra si při propadu snímků sama snižuje rozlišení.

## Struktura kódu

| Cesta | Co tam je |
|---|---|
| `server/` | HTTP a WebSocket server, místnosti, kola, zásahy, ekonomika, umělá inteligence zvěře |
| `server/modes/` | herní režimy |
| `client/game/` | ovládání, pohyb, střelba, kamera, síť |
| `client/render/` | modely, mapy a efekty (three.js) |
| `client/ui/` | menu, HUD, obchod, zvuky |
| `shared/` | kód společný pro server i klienta: data (`defs.js`), kolize (`world.js`), mapy |
| `test/` | testy |
| `docs/CONTRACT.md` | síťový protokol a rozhraní mezi částmi |

Modely, textury i zvuky se generují v kódu, žádné soubory s nimi v projektu nejsou.

### Nová zbraň

1. Přidej záznam do `WEAPONS` v `shared/defs.js` (na konec, pořadí se posílá po síti).
2. Model: `client/render/models/weapons/`.
3. Zvuk výstřelu: `client/ui/sounds.js`.
4. Popisek v obchodě: `WEAPON_BLURBS` v `client/ui/text.js`.
5. Úplně nová kategorie musí být i v `CATEGORY_NAMES` (`client/ui/text.js`) a v `GROUPS` (`client/game/weapons.js`).

### Nové zvíře

1. Záznam v `ANIMALS` v `shared/defs.js`. Nový typ schopnosti potřebuje i obsluhu na serveru (`server/combat.js`) a v klientovi.
2. Model: `client/render/models/animals.js`, pohled z první osoby v `client/render/models/view/`.
3. Hlas: `VOICES` v `client/game/events.js`.
4. Má-li se objevovat jako divoká zvěř, přidej ho do `POOL` v `server/ai.js`.

### Nová mapa

1. Vytvoř `shared/maps/<id>.js` s funkcí `build()` (formát je v `docs/CONTRACT.md`, pomocné funkce v `shared/maps/kit.js`).
2. Zaregistruj ji v `shared/maps/index.js` a v `MAPS` v `shared/defs.js`.
3. Vzhled: barvy terénu v `client/render/map/ground.js` (`COLORS`, bez nich se mapa nevykreslí), nové typy objektů v `props.js` a `foliage.js`.
4. Volitelně náhled v `client/ui/art.js` (`PREVIEWS`) a zvuky prostředí v `client/ui/audio.js`.
5. Spusť `npm test`, testy map projdou všechny mapy z `MAPS`.

### Nový režim

1. Vytvoř `server/modes/<id>.js` s háčky popsanými v `server/modes/index.js` (vzor je `teams.js`).
2. Přidej ho do `MODE_IMPL` v `server/modes/index.js` a do `MODES` v `shared/defs.js`. Volba režimu se v lobby ukáže sama, jakmile jsou aspoň dva.
3. Lobby, HUD a tabulka počítají se dvěma týmy a poločasy, takže režim typu všichni proti všem potřebuje úpravy i v klientovi.
