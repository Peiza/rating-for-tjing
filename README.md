<img src="docs/ikon.svg" alt="" width="96">

# Rating+ for Tjing (unofficial)

Välj själv vilken rating du ser på tjing.se: PDGA, Tjing eller båda. Tjing visar oftast bara den ena. Tillägget lägger till den som saknas och döljer den du inte vill se.

I lagtävlingar visar Tjing antingen lagnamnet eller spelarna, beroende på vad arrangören har valt. Med tillägget ser du båda, tillsammans med spelarnas rating och lagets snitt.

Inofficiellt webbläsartillägg, utan koppling till Tjing eller PDGA. Hette tidigare Rating for Tjing.

**Installera:** [Chrome](https://chromewebstore.google.com/detail/rating-for-tjing-unoffici/bemgfpoibdokncaghpepgmmhnmbdgapk) · [Microsoft Edge](https://microsoftedge.microsoft.com/addons/detail/rating-for-tjing-unoffic/mhmcilopbjkooaacnkfhjnmfeiklombo) · [Android](#android) · [iPhone och iPad](#iphone-och-ipad)

- Sortera spelar- och laglistor på rating, högst eller lägst först
- Klicka på en PDGA-rating för att öppna spelarens sida på pdga.com
- Visa skillnaden mellan PDGA-rating och Tjing-rating, åt valfritt håll
- Se spelarens klubb i resultat, grupper och statistik, och PDGA-numret om du vill
- Se rating och klubb vid namnet i en ronds resultat, utan att fälla ut raden
- Visa lagets snittrating i lagtävlingar, för PDGA, Tjing eller blandat
- Välj om du vill se lagnamn och spelare eller bara spelarna
- Rubrikraden sitter kvar högst upp när du skrollar i listorna
- På datorn göms menyerna när du skrollar ner, och flikarna kommer fram när du skrollar upp lite
- Välj rating, klubb och PDGA-nummer för sig i listor, grupper och rondresultat
- Fungerar i anmälningslistor, väntelistor, resultat, grupper och statistik

## iPhone och iPad

Kräver iOS 16.4 eller senare och gratisappen **Userscripts** av Justin Wasack. Så här ser den ut i App Store:

<a href="https://apps.apple.com/app/userscripts/id1463298887"><img src="https://raw.githubusercontent.com/quoid/userscripts/dfd3a174abab228c082434d53be58c4acf481404/public/ext/safari-15/images/icon-256.png" alt="Ikonen för appen Userscripts: tecknen &lt;/&gt; på ljus botten" width="96"></a>

**[Hämta Userscripts i App Store](https://apps.apple.com/app/userscripts/id1463298887)**

1. Installera [Userscripts](https://apps.apple.com/app/userscripts/id1463298887), öppna appen och välj en mapp för skripten.
2. Slå på Userscripts bland Safaris tillägg i Inställningar.
3. Öppna [skriptet](https://raw.githubusercontent.com/Peiza/rating-for-tjing/main/userscript/rating-plus-for-tjing.user.js) i Safari, öppna Userscripts från sidmenyn och installera.
4. Öppna en tävling på tjing.se, öppna Userscripts från sidmenyn och tillåt det på tjing.se.

Inställningarna öppnas med R-knappen nere till höger på en tävlingssida.

Ny version? Öppna skriptet i steg 3 igen och installera över den gamla.

![Två telefoner: rating, klubb och lagsnitt i Groups, och inställningarna som öppnas med R-knappen. Påhittade lag och spelare](docs/rating-iphone.png)

## Android

Fungerar i **Microsoft Edge** på Android. Det är den enda webbläsaren på Android som är testad.

1. Öppna [tilläggets sida](https://microsoftedge.microsoft.com/addons/detail/rating-for-tjing-unoffic/mhmcilopbjkooaacnkfhjnmfeiklombo) i Edge på telefonen och installera. Edge kan varna för att tillägget inte är verifierat för mobilen.
2. Öppna en tävling på tjing.se.

Inställningarna: öppna Edges meny, välj **Tillägg** och tryck på **Rating+ for Tjing**, inte på "Hantera tillägg".

## Så ser det ut

**Spelarlista med PDGA-rating, Tjing-rating och skillnaden**

![Spelarlista med PDGA-rating och Tjing-rating, påhittade spelare](docs/rating-spelare.png)

**Resultatet från en rond, med rating och klubb vid namnet**

![Resultat från en rond med rating och klubb under varje namn, den första raden utfälld. Påhittade spelare](docs/rating-rond.png)

**Laglista med lagnamn, spelare och lagets snitt**

![Laglista med rating för varje spelare, påhittade lag](docs/rating-lag.png)

## Installera för hand

Behövs bara om du inte vill eller kan använda butikerna ovan. Ladda först ner projektet med **Code → Download ZIP** och packa upp det.

### Chrome och Edge på dator
1. Öppna `chrome://extensions` (i Edge `edge://extensions`).
2. Slå på **Utvecklarläge**.
3. Välj **Läs in okomprimerat tillägg** och peka på mappen `tillagg`.
4. Låt mappen ligga kvar. Tas den bort slutar tillägget att fungera.

### Firefox på dator
1. Öppna `about:debugging#/runtime/this-firefox`.
2. Välj **Läs in tillfälligt tillägg** och peka på filen `tillagg/manifest.json`.

I Firefox försvinner ett tillägg som installerats så här när webbläsaren stängs.

### Uppdatera
Tillägg som installerats för hand uppdateras inte av sig själva. Ladda ner den nya versionen, ersätt filerna i mappen och klicka på uppdateringspilen på tilläggssidan.

## Använda
Öppna anmälda, väntelistan, resultatet, grupperna eller statistiken i en tävling på tjing.se. Klicka på en rubrik i spelar- eller laglistan för att sortera. På datorn klickar du på tilläggets ikon för att välja vad som visas och språk (svenska eller engelska).

## Integritet
Tillägget skickar inget till utvecklaren. Läs [integritetspolicyn](https://peiza.github.io/rating-for-tjing/).

## Stöd
Gillar du tillägget? [Bjud mig på en kaffe på Ko-fi](https://ko-fi.com/peiza). Det är helt frivilligt och låser inte upp något.
