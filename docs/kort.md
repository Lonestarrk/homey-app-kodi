# Korten i Homey

Här står vad varje flödeskort i Kodi-appen gör. Du hittar korten i Homey när du skapar ett flöde och väljer Kodi.
[In English](cards.md)

Bra att veta:

- **Titlar behöver inte vara exakta.** Passar flera filmer lika bra gör kortet inget, utan säger vilka det hittade.
  Lägg då till årtalet, till exempel `Dune 2021`.
- **Taggar** är det ett kort lämnar ifrån sig, så att nästa kort i flödet kan använda det. Taggar från Då-kort fungerar
  bara i Avancerat flöde.
- **Appen frågar Kodi var femte sekund.** Ett flöde kan därför starta några sekunder sent.

## När …

| Kort | Körs när | Tagg |
| --- | --- | --- |
| En titel började spelas | Något startar: en film, ett avsnitt eller en annan video | Titel |
| En film startade | En film i biblioteket startar, inte ett avsnitt | Titel |
| Ett avsnitt startade | Ett avsnitt i biblioteket startar, även när nästa startar av sig självt | Titel |
| Uppspelningen pausades | Du pausar | Titel |
| Uppspelningen återupptogs | Något pausat fortsätter | Titel |
| En film är färdigsedd | Filmen tar slut, eller stoppas under den sista tiondelen | Titel |
| Uppspelningen stoppades | Inget spelas längre | |

## Då: starta Kodi

| Kort | Vad det gör |
| --- | --- |
| Starta Kodi på Android TV | Väcker skärmen, stänger skärmsläckaren och startar Kodi. Är Kodi redan öppet får det vara i fred |

Fungerar när Kodi körs på en Android-enhet, som Nvidia Shield. Så här förbereder du enheten:

1. Slå på utvecklaralternativen: tryck sju gånger på **Version** under **Inställningar**, **Enhetsinställningar**, **Om**.
2. Slå på **Nätverksfelsökning** under **Utvecklaralternativ**.
3. Kör kortet. Tv:n frågar om felsökning ska tillåtas. Bocka i **Tillåt alltid** och välj OK.

När Kodi är stängt visar Kodi-enheten en varning, och dess kort ger ett fel som tipsar om det här kortet. De startar inte
Kodi själva.

Kodi behöver några sekunder på sig att starta. Lägg en fördröjning före ett kort som spelar något. Nätverksfelsökning
låter godkända enheter styra Android-enheten, så godkänn bara Homey och andra som du känner igen.

## Då: spela film

| Kort | Vad det gör |
| --- | --- |
| Spela en film | Du söker och väljer filmen i en lista. Startar där du slutade eller från början |
| Spela en film efter titel | Du skriver titeln, eller använder en tagg |
| Visa en films informationssida | Öppnar filmens sida i Kodi på tv:n. Fungerar inte medan något spelas |
| Föreslå en osedd film | Slumpar en osedd film med minst det betyg du anger. Betyg är i procent, så 7,5 på IMDb är 75. Taggar: titel, genre, minuter och betyg |
| Spela den föreslagna filmen | Startar det senaste förslaget |

## Då: spela serier

| Kort | Vad det gör |
| --- | --- |
| Spela nästa avsnitt av en serie | Du väljer serien i en lista. Startar det första osedda avsnittet efter det senaste du har sett |
| Spela nästa avsnitt av en serie efter namn | Samma sak, men du skriver namnet eller använder en tagg |
| Spela ett avsnitt | Du väljer serie och avsnitt |

## Då: spellistor

En spellista är utvalda avsnitt av en serie. Listorna sparas på din Homey.

| Kort | Vad det gör |
| --- | --- |
| Spara en spellista med avsnitt | Skriv avsnitten som `1x10, 1x13-16, s2`, där `s2` är hela säsong 2. Samma namn ersätter den gamla listan. Taggar: antal avsnitt, och avsnitt som saknas i biblioteket |
| Spela en spellista | Fortsätter där listan slutade, eller börjar om. Tagg: avsnittet |
| Hämta alla spellistor | En rad per lista, med avsnittet som är på tur. Taggar: listorna och antalet |
| Ta bort en spellista | Tar bort listan, inte avsnitten |

## Då: styra det som spelas

| Kort | Vad det gör |
| --- | --- |
| Hoppa framåt eller bakåt | Hoppar så många minuter du anger |
| Byt kapitel | Nästa eller föregående. Saknar videon kapitel hoppar Kodi en bit i stället |
| Visa svensk text | Sätter på svensk text. Finns ingen laddas en ner, vilket kräver en texttjänst i Kodi |
| Prova en annan svensk text | När texten är ur synk |
| Stäng av texten | Stänger av texten |
| Stoppa uppspelningen | Stoppar |
| Visa en notis | Visar en kort text på tv:n |

## Då: hämta listor

Listorna kommer som taggar med en rad per titel.

| Kort | Vad det ger |
| --- | --- |
| Hämta en lista på filmer | Filmer som matchar en titel, genre, ett år eller en regissör, högst 100. Taggar: filmerna, bästa träff och antal träffar |
| Hämta alla filmer | Hela filmbiblioteket med genre, regissör och om du har sett filmen |
| Hämta alla serier | Alla serier med genre och hur många avsnitt du har sett |
| Hämta det senast tillagda | De nyaste filmerna eller avsnitten |
| Hämta mina favoritfilmer | De 20 filmer du har sett flest gånger. Kan också visas i Homeys tidslinje |

## Då: sedda filmer och antal visningar

| Kort | Vad det gör |
| --- | --- |
| Markera en film som sedd eller osedd | Sedd behåller antalet om filmen redan är sedd. Osedd nollställer det |
| Ändra hur många gånger en film är sedd | Ersätter antalet i Kodi med det du anger. 0 gör filmen osedd. Taggar: filmen och antalet innan |
| Säkerhetskopiera visningarna | Sparar antalet för varje sedd film på din Homey. Taggar: listan och antal filmer |
| Återställ visningarna | Höjer de antal som är lägre i Kodi än i kopian. Taggar: återställda filmer och filmer kvar. Kör det igen om några är kvar |

Kodi kan glömma antalet när du flyttar filmer och skannar om biblioteket. Gör så här:

1. Kör **Säkerhetskopiera visningarna**.
2. Flytta filerna och kör **Uppdatera biblioteket**. Vänta tills Kodi är klar.
3. Kör **Återställ visningarna**.

Kopian ligger i Kodi-enheten i Homey och försvinner om du tar bort enheten. Den gäller filmer, inte avsnitt. En ny kopia
behåller alltid det högsta antalet, så det gör inget om du kör den efter att Kodi har glömt. Ändrar du ett antal med ett
kort i appen ändras det i kopian också. Sänker du det i Kodi kommer det gamla antalet tillbaka när du återställer.

## Då: sköta biblioteket

| Kort | Vad det gör |
| --- | --- |
| Uppdatera biblioteket | Kodi letar efter nya filmer och avsnitt i bakgrunden |
| Uppdatera en mapp i biblioteket | Letar efter nya filer i bara en mapp eller share. Se nedan |
| Rensa biblioteket | Tar bort poster vars filer är borta. **Disken eller servern med filmerna måste vara på**, annars kan även de filmerna tas bort ur biblioteket |

### Uppdatera en mapp

Klicka i mappfältet för att se dina videokällor i Kodi. Skriv namnet på en och ett snedstreck, till exempel `Filmer/`,
för att se mapparna i den, och fortsätt så: `Filmer/4K/`. Adressen står under varje mapp.

- **I bakgrunden**: inget syns på tv:n. Kodi hoppar över mappar som är undantagna från biblioteksuppdateringar.
- **Via tv:n, även om den är undantagen**: uppdaterar mappen även om du har undantagit den. Kodi kan bara göra det från
  skärmen, så appen öppnar mapplistan några sekunder och går sedan till Kodis startsida. Det går inte medan något spelas.

Mappen behöver en innehållstyp i Kodi, till exempel filmer eller serier, annars hittar Kodi inget. Kodi gör en
uppdatering i taget: pågår en redan ger kortet ett fel, och den som pågår fortsätter.

Taggen Resultat säger om Kodi började leta. För ett säkert svar slår du på fjärrstyrning från program på **andra system** i
Kodi, under Inställningar > Tjänster > Kontroll. Då ger kortet ett fel om Kodi inte började. Utan det kan en mycket kort
uppdatering missas, och då säger taggen det. En undantagen mapp som uppdateras i bakgrunden räknas också som påbörjad,
fast Kodi hoppar över den.
