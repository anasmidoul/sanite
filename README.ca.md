# salud

[English](README.md) | Català | [Castellano](README.es.md)

Aquest text és una traducció: si no coincideix amb el text en anglès, val el text en anglès.
L'eina i els seus missatges són en anglès.

Una eina de línia d'ordres per a macOS que et mostra la **teva** medicació, les teves cites,
els teus informes, els teus diagnòstics, les llistes d'espera per a una operació, les teves notificacions i les hores lliures per demanar cita de [La Meva Salut](https://lamevasalut.gencat.cat), el portal públic de salut de Catalunya.
També obre els portals d'[altres comunitats d'Espanya](#altres-comunitats-despanya), d'una manera més senzilla que ningú no ha provat encara amb un pacient de debò.

Hi entres tu, en una finestra normal de Chrome. Després l'eina llegeix el que el web mostra a la pantalla i t'ho escriu
al terminal. No et demana mai la contrasenya. Pot **reservar una visita d'atenció primària, i anul·lar-ne una**:
al terminal, només després que escriguis «yes», i amb un programa d'IA, només si li has donat accés.

> **No oficial.** La Generalitat de Catalunya, el Departament de Salut i el CatSalut no han fet ni aprovat aquest projecte,
> ni hi donen suport. No dona consells mèdics. Si alguna cosa d'aquí no coincideix amb La Meva Salut,
> la que val és La Meva Salut.

## Llegeix això abans de fer-la servir

- **Et podrien suspendre l'accés.** Les [condicions de La Meva Salut](https://lamevasalut.gencat.cat/v2/avis-legal)
  no diuen res sobre l'automatització. Sí que restringeixen la còpia del contingut del web, i permeten que el servei et suspengui
  l'accés si incompleixes les condicions. Aquest risc és teu, com a pacient. Llegeix-les i decideix-ho tu.
- **No l'executis dins d'un assistent d'IA si no vols compartir-ne el resultat.** Si executes `salud` des de Claude Code,
  Cursor, Codex o una eina semblant, tot el que escriu s'envia a aquell proveïdor d'IA. Fes servir una aplicació de terminal a part.
  Per deixar que una IA ho llegeixi a propòsit, mira [Ús amb un assistent d'IA](#ús-amb-un-assistent-dia).
- **Fes-la servir només per a un historial que tinguis permís per veure**: el teu, o un que La Meva Salut et deixi obrir com a representant.
- **Només s'ha provat breument amb un compte real.** Encara no s'ha comprovat, camp per camp, cap prescripció, cita ni informe
  real. Mira [Què s'ha provat](#què-sha-provat).

## Instal·lació

Necessites macOS, [Node.js](https://nodejs.org) 24 o posterior, i Google Chrome a `/Applications`.

Escriu aquestes línies a l'aplicació Terminal:

```sh
git clone https://github.com/anasmidoul/salud-cli.git
cd salud-cli
npm ci
npm link
```

`npm ci` instal·la les eines de compilació i compila l'eina. `npm link` fa que `salud` funcioni a tots els terminals. Per desfer-ho: `npm rm -g salud-cli`.

Sense `git`: a GitHub, tria Code > Download ZIP i descomprimeix el fitxer. Escriu `cd ` amb un espai, arrossega la carpeta a la finestra del Terminal, prem Enter i continua amb `npm ci`.

Si et saltes `npm link`, o si acaba amb `EACCES` (és habitual amb l'instal·lador de nodejs.org), no facis servir `sudo`: escriu `node dist/main.js` allà on aquesta pàgina diu `salud`.
Això només funciona dins de la carpeta salud-cli: a cada finestra nova del Terminal, primer escriu `cd ` amb un espai, arrossega la carpeta a la finestra i prem Enter.

Per actualitzar-la: executa `salud logout`, i després `git pull` i `npm ci` a la carpeta salud-cli. `git pull` tot sol no canvia res. Amb un ZIP, descomprimeix el nou i
repeteix tots els passos de la instal·lació a la carpeta nova, també `npm link`. Si un programa d'IA fa servir `salud`, després torna'l a iniciar.

## Ús

```sh
salud login
salud meds
salud reports
salud reports 1
salud slots
salud book
salud logout
```

1. `salud login` obre una finestra de Chrome. Inicia-hi la sessió, espera la pàgina d'inici, torna al terminal i prem Enter.
2. Després escriu les ordres d'una en una. Cadascuna mostra la resposta al terminal. `salud help` les mostra totes.
3. `salud logout` quan acabis.

La Meva Salut ha d'estar en **català o castellà**. Si et mostra l'avís de galetes, respon-lo abans de prémer Enter: Chrome
comença buit, i per això l'avís torna a sortir cada vegada que inicies la sessió.

Quan has premut Enter, `login` mostra el nom de la persona que té l'historial obert i et pregunta si és la correcta.
Si pots obrir l'historial de més d'una persona, primer tria la persona a la finestra de Chrome.

| Ordre | Què fa |
|---|---|
| `salud login` | Obre una finestra nova de Chrome, on inicies la sessió tu. Totes les altres ordres necessiten això primer |
| `salud window` | Mostra la finestra de Chrome, que si no està amagada. L'ordre següent la torna a amagar |
| `salud status` | Diu si tens la sessió oberta i quants minuts en queden. No mostra dades de salut |
| `salud logout` | Prem el botó «Tancar sessió» de La Meva Salut i n'accepta la pregunta, tanca Chrome i n'esborra les dades |
| `salud meds` | Els medicaments que tens prescrits ara: nom, principi actiu, dosi, via d'administració, durada, vigència, comentaris, professional que els ha prescrit, última dispensació, disponibilitat |
| `salud meds --previous` | Les prescripcions que ja s'han acabat: només el nom i la data de finalització. No n'obre cap |
| `salud appointments` | Les teves properes visites: data, hora, tipus, centre, lloc, servei, professional, observacions |
| `salud appointments --past` | Les visites que ja has fet, tal com les mostra la llista: data, hora, títol, modalitat de la visita i les línies de sota, com ara el servei i el lloc. No n'obre cap |
| `salud reports` | La llista dels teus informes i resultats de laboratori dels últims dos anys: data, títol, centre i servei, i si cadascun té un PDF o una imatge. **Cadascun porta un número al davant: 1, 2, 3...** No n'obre cap |
| `salud reports 1` | Mostra el text de l'informe número 1 d'aquella llista. Per veure'n un altre, escriu el seu número en lloc de l'1. Si l'eina no té la certesa de com s'ha de llegir, no mostra cap valor, diu per què i obre l'original a la finestra de Chrome |
| `salud reports 1 --window` | Mostra l'original de l'informe número 1 en una pestanya nova de la finestra de Chrome |
| `salud reports --from 2020-01-31` | La mateixa llista, però des d'aquell dia: qualsevol dia des de 1990-01-01 fins avui. També pots escriure `31/01/2020`. Els números poden canviar: fes servir els de l'última llista que has vist |
| `salud diagnoses` | Els diagnòstics que La Meva Salut anomena actius: només el nom i des de quan. No n'obre cap |
| `salud diagnoses --past` | Els que anomena inactius: el nom i una data |
| `salud waiting-lists` | Les llistes d'espera per a una operació en què ets: estat, centre, dates i temps d'espera habituals |
| `salud notifications` | Els missatges que t'ha enviat La Meva Salut: data, títol, text sencer, si els mostra com a no llegits, i el text de l'enllaç. No n'obre cap |
| `salud notifications --window` | Mostra la pàgina d'aquests missatges a la finestra de Chrome. Si el teu compte té la pàgina més antiga de La Meva Salut, no se sap si això els marca com a llegits |
| `salud slots` | **Busca hores lliures. No reserva mai res.** Mostra per a què pot ser una visita, i tu escrius un número. Mostra la primera hora lliure i les hores lliures d'aquell dia, i pots escriure un altre dia. Sota les hores surt l'ordre que en reserva una. Mira [més avall](#hores-lliures) |
| `salud slots 4` | Sense preguntes: la primera hora lliure per al motiu número 4 d'aquella llista, i les hores lliures d'aquell dia. Amb un dia al final, com a `salud slots 4 2033-01-05`, mostra les hores lliures d'aquell altre dia, de dilluns a divendres. Abans, executa `salud slots` un cop després de cada inici de sessió, per veure la llista. No reserva res. Mira [més avall](#hores-lliures) |
| `salud book 4 2033-01-05 09:30` | Sense les primeres preguntes: et mostra exactament aquella hora, i la reserva si escrius «yes» |
| `salud book` | **Reserva una visita pas a pas.** Tries per a què és la visita, el dia i l'hora. Després mostra exactament aquella visita, i tu escrius «yes» (sí) o «no». Si l'eina no va poder saber si una visita que vas preparar abans va quedar reservada, primer mostra les teves properes visites i t'ho pregunta. Mira [més avall](#reservar-una-cita) |
| `salud cancel` | **Anul·la una visita.** Mostra les visites que hi ha al web de reserva del teu centre, pregunta quina, i escrius «yes» o «no». Mira [més avall](#anullar-una-visita) |
| `salud login --ai` | El mateix que `login`, i durant aquesta sessió un programa d'IA pot llegir el teu historial i reservar una visita. Mira [més avall](#ús-amb-un-assistent-dia) |
| `salud regions` | Els portals de les [altres comunitats d'Espanya](#altres-comunitats-despanya). `salud login` amb un d'aquests noms l'obre, i `salud open` en mostra les parts |
| `salud inspect meds` | L'estructura d'una pàgina sense les teves dades, per [informar d'un problema](#informar-dun-problema). També per a `previous-meds`, `appointments`, `past-appointments`, `reports`, `notifications` i `booking` |
| `salud inspect page` | El mateix per a la pàgina de La Meva Salut que tens oberta, com ara eConsulta. No hi prem res |

Posa `--json` al final d'una ordre que mostra una llista, o de `salud slots 4`, per obtenir un format que altres programes poden llegir. `salud slots` només fa les preguntes
en un terminal: amb `--json`, o dins d'un script, mostra la llista de motius i acaba.

Després d'entrar, l'eina amaga aquell Chrome, no el teu. Mentre llegeix una pàgina, diu a Chrome que continuï com si la pàgina es veiés: si no, Chrome gairebé l'aturaria. Quan s'obre el web de reserva més antic, la vora de la finestra pot aparèixer un moment en un racó de la pantalla. Chrome torna quan La Meva Salut et necessita, o amb `salud window`. La seva icona es queda al Dock: no surtis d'aquell Chrome.

Mentre s'executa una ordre, no toquis la finestra de Chrome. La sessió queda oberta fins a `salud logout`, com a màxim
24 hores. S'acaba abans si La Meva Salut la tanca o si tanques la finestra. Llavors has de tornar a iniciar la sessió. L'eina no inicia mai la sessió per tu, ni demana res a La Meva Salut només per mantenir-la oberta. Mentrestant, qui pugui fer servir el teu usuari del Mac pot llegir el teu historial: bloqueja el Mac quan el deixis.

El text mèdic surt exactament com el mostra La Meva Salut, en català o castellà. L'eina no el tradueix ni
l'interpreta. Només en treu els caràcters que podrien controlar el teu terminal. La traducció pròpia de Chrome està desactivada en aquella finestra. Si
tot i així hi tradueixes una pàgina, l'eina s'atura (codi de sortida 7), perquè les paraules ja no són les de La Meva Salut.

### Llegir un informe

`salud reports 1` prem el botó «Descarregar» de La Meva Salut per a aquell informe. Normalment aquest botó desa un fitxer. En lloc d'això, l'eina agafa
el PDF de la memòria de la pàgina i atura el desament. Així no hi ha cap fitxer per descarregar, buscar o esborrar.

El text surt tal com està escrit. No es converteix, ni es corregeix, ni s'explica res. Cada valor es queda a la línia del seu
nom, unitat i interval, o entre les línies d'un nom que n'ocupa més d'una. Les columnes es col·loquen de manera que l'encapçalament més proper
a un valor a la pàgina també sigui el més proper aquí, i poden ser més amples que a la pàgina. Si falta una unitat, continua faltant.
L'eina **no mostra cap valor** quan

- l'informe és un document escanejat o és sobretot una imatge (codi de sortida 23),
- un valor no es pot relacionar amb certesa amb una sola fila, hi ha textos sobreposats, o el fitxer no diu a quins caràcters corresponen les seves formes (24),
- dues cel·les poden semblar-ne una, o una pot semblar-ne dues (24): dos textos es toquen, o estan separats per menys d'uns 0,4 de la mida de la lletra sense
  cap espai ni línia de taula entremig, o un text més petit al costat d'un de més gran pot ser un exponent o una cel·la a part. Per això es rebutgen
  la majoria dels informes amb columnes que gairebé es toquen, i la majoria dels que no tenen espais entre les paraules i només les separen a la vista,
- les columnes no caben en un terminal de manera que cada valor quedi més a prop del seu encapçalament que de cap altre (24),
- algun text passa de la vora del paper, on una part queda tallada, o és fora del paper (24),
- s'ha afegit alguna cosa damunt del text o hi ha alguna cosa amagada: un segell o una nota afegits al fitxer acabat, una ratllada, un
  camp de formulari omplert, una capa amagada o text invisible (24),
- el fitxer està malmès, incomplet, protegit amb contrasenya o fa més de 20 MB (25).

Llavors s'obre l'original a la finestra de Chrome. Amb el codi de sortida 24, el missatge acaba amb el número de la comprovació que ha aturat l'eina, com ara `(check 12)`. No diu
res del teu informe: escriu-lo quan informis del problema.

`salud reports 1 --window` obre l'original directament. Fes-ho també abans de refiar-te d'un valor: els colors, els dibuixos, les caselles marcades i
les imatges no surten. El text que la pàgina amaga darrere d'una forma o d'una imatge, escrivint-lo en blanc o tallant-lo, **sí que** surt sencer,
i també un informe amb un segell que és una imatge o un text inclinat, com ara «anul·lat». L'eina no ho pot detectar.

### Hores lliures

`salud slots` mostra la llista dels motius que surten a la pàgina de La Meva Salut. No és una llista del que ofereix el teu centre: només se sap si hi ha una hora lliure
quan s'ha consultat un motiu concret.

- Per a la majoria dels motius, La Meva Salut proposa un dia i una hora. A la llista no porten cap marca.
- Els altres porten la marca `[only in the window: ...]` (només a la finestra), perquè La Meva Salut primer et fa preguntes, només accepta una sol·licitud escrita o obre una altra llista. L'eina no n'obre cap. Posa
  la finestra de Chrome al davant, i allà continues tu. No respon mai cap pregunta ni escriu cap text per tu.

Què has de saber abans de consultar un motiu:

- **La Meva Salut rep el motiu**, juntament amb el que ja sap de tu, com ara l'edat i el sexe. La seva pàgina també registra el nom del motiu que prems.
- Cada motiu, dia o hora que escrius fa una cerca nova, i La Meva Salut torna a rebre el motiu. L'eina no cerca mai tota sola. Després surt de la pàgina amb els botons de La Meva Salut.
  Si una cerca falla o l'atures, l'eina obre la teva agenda, perquè no quedi a la pantalla cap hora que no hagis triat. Després del codi de sortida 7 la pàgina es queda oberta, perquè
  et necessita a tu: no hi enviïs cap hora que no hagis triat.
- **Una hora que es mostra no està reservada.** Al codi públic de la pàgina de La Meva Salut no s'ha trobat res que la reservi. Un minut després, l'hora pot haver desaparegut.
- Pots demanar un dia feiner des del primer dia proposat fins a quatre setmanes després d'aquella setmana. Per a cada setmana, La Meva Salut pregunta al seu servidor per tots els dies,
  i per això l'eina no va més enllà.
- **Que no hi hagi hores no vol dir que estigui ple.** La Meva Salut mostra el mateix quan falla la seva pròpia consulta, i l'eina ho diu cada vegada.
- Una pregunta, un avís mèdic o un missatge que l'eina no coneix l'atura (codi de sortida 7, o 8 al [web de reserva més antic](#el-web-de-reserva-més-antic)).

Això no és per a urgències. Truca al 112, o al 061 Salut Respon.

### Reservar una cita

`salud book` t'hi porta pas a pas: per a què és la visita, després el dia i l'hora, i després sí o no. Si ja saps les dues primeres coses, per exemple per `salud slots`, `salud book 4 2033-01-05 09:30` va
directament a l'últim pas. Fa servir els números de l'última llista de motius.
El dia es pot escriure `2033-01-05` o `5/1/2033`, i l'hora `09:30` o `9:30`.

En aquest últim pas, l'eina torna a buscar aquella hora, tria exactament aquell dia i aquella hora, comprova que La Meva Salut
ara proposa el mateix, i mostra la persona, el professional, el servei, el centre, el lloc i la modalitat de la visita. **En aquell moment no hi ha res reservat.** Comprova-ho, i escriu `yes` per reservar-la.
Llavors l'eina prem l'últim botó de La Meva Salut, «Enviar sol·licitud» («Enviar solicitud»). També el pots prémer tu a la finestra de Chrome (`salud window` la mostra, des d'un altre terminal), per exemple per afegir-hi abans un comentari, i després prémer Enter al terminal.
Si escrius `no`, prems Ctrl-C, o prems Enter sense haver premut aquell botó, l'eina diu **NOT BOOKED** (no reservada; codi de sortida 15) i surt d'aquella pàgina.

- **Això reserva la visita de debò.** Prem aquest botó com a màxim una vegada, i no ho torna a fer mai tota sola. Just abans, comprova que hi ha obert l'historial de la mateixa
  persona i que la pàgina encara mostra exactament el que ha escrit. Si no, no el prem. Si ja l'has premut tu, l'eina ho veu i no el torna a prémer.
- Mentre reserva, el codi que prem coses rebutja qualsevol altre control que pugui enviar, reservar, anul·lar, marcar com a llegit o pujar fitxers. Una prova li ho demana de totes les maneres que pot. Només escriu el motiu amb les teves paraules al [web de reserva més antic](#el-web-de-reserva-més-antic), i no respon cap pregunta. Si La Meva Salut en fa una, l'eina s'atura.
- Després torna a llegir la teva agenda. Diu **BOOKED** (reservada) només si ara hi ha una visita aquell dia i a aquella hora, i abans no hi era.
- Si no, diu **UNKNOWN** (no se sap; codi de sortida 34), mai «no reservada». La Meva Salut pot conservar una còpia més antiga de l'agenda durant uns cinc minuts, i per això una reserva nova
  pot no sortir de seguida. Torna-ho a mirar més tard, o truca al teu centre. L'eina no ho torna a provar mai tota sola.
- NOT BOOKED només surt si aquella hora encara és a la pantalla i la pàgina no ha anotat que ningú hagi premut l'últim botó des que l'eina ha triat el motiu. Després de NOT BOOKED, aquell botó ja no fa res en aquella pàgina. Si mentrestant has
  anat a una altra pàgina de La Meva Salut, o la tens oberta en una segona pestanya, el resultat és UNKNOWN. L'eina no se n'adona si ja has tancat aquesta segona pestanya o ja mostra un altre web.
- Després d'UNKNOWN, o si tanques el terminal abans de la resposta, el següent `salud book`, també sense cap hora, primer mostra les teves properes cites i quan es va preparar la reserva anterior.
  Quan sàpigues com va acabar, escriu `settled` (resolta). Si era per a una altra persona, obre primer l'historial d'aquella persona. Per recordar-ho, l'eina
  conserva un fitxer petit, `~/Library/Caches/salud-cli/booking`. Només conté quan es va preparar la reserva, fins quan es pot haver enviat i si era al web més antic. Es conserva després de tancar la sessió, fins que això queda resolt.
- Si prems tu el botó, fes-ho només quan l'eina hagi dit que l'hora està a punt. Si l'ordre s'atura abans, l'eina obre la teva agenda, tret que ja l'hagis premut. Després del codi de sortida 7, la pàgina també es queda oberta.
- Quan hagis premut el botó, deixa la pàgina oberta fins que La Meva Salut hagi respost. L'eina també ho espera, i passat un minut i mig s'atura i no toca aquella pàgina. Anota a la pàgina que el botó s'ha premut, tant si ho has fet tu com si ho ha fet ella.
  En una pàgina de cites que hagis obert tu no ho pot anotar, i no se sap quin aspecte té la pàgina real mentre envia: si no mostrés cap canvi durant més de sis segons, l'eina podria marxar-ne massa aviat.
- Una ordre posterior de `salud` que obri una pàgina treu de la pantalla una hora que no hagis enviat, o una sol·licitud que estiguis escrivint en aquella finestra.
- Mentre l'eina espera el teu «yes» o «no», les altres ordres es rebutgen, menys `salud status`, `salud window` i `salud logout`. Si mentrestant s'acaba la sessió, el
  resultat és UNKNOWN.
- Si ja hi ha una visita aquell dia a aquella hora, o si l'hora ja no hi és, no comença res (33, 31).

Per anul·lar una visita, mira [més avall](#anullar-una-visita). Cap web no deixa canviar-ne una: anul·la-la i reserva'n una altra.

### Anul·lar una visita

`salud cancel` mostra les properes visites que hi ha al web de reserva del teu centre, pregunta quina vols, te la torna a mostrar i només l'anul·la després que escriguis `yes`. Un programa d'IA pot fer el mateix si l'hi demanes i li dius que sí.

- **No es pot desfer.** L'hora passa a una altra persona.
- De moment només funciona al [web de reserva més antic](#el-web-de-reserva-més-antic). A les pàgines noves de La Meva Salut, obre la visita a la teva agenda i fes servir «Anul·lar la cita». Les visites d'altres centres, com ara un hospital, tampoc no són en aquesta llista.
- Només anul·la una visita que es vegi exactament com al manual públic del web: el motiu, el dia, el centre, el telèfon i, a sota, el seu propi botó. En qualsevol altra forma s'hi nega, i ho fas tu al web.
- L'eina prem una sola vegada el botó d'anul·lar del web, i només diu que sí a la pregunta del web si és un simple «segur que vols anul·lar aquesta cita?». Qualsevol cosa més, com ara un motiu o tota una sèrie de cites, la llegeixes i la respons tu a la finestra de Chrome.
- Després torna a obrir la llista. Diu CANCELLED (anul·lada) només si aquella visita ja no hi és i totes les altres sí. Si la llista és buida, només ho diu si el mateix web ha escrit que la visita s'ha anul·lat. Si no ho pot saber, ho diu (codi de sortida 41).
- Per canviar una visita d'hora, potser l'has d'anul·lar primer: el web no mostra hores per a un tipus de visita que ja tens. Llavors perds la teva hora, encara que no n'hi hagi cap de millor lliure. El teu centre la pot canviar per telèfon.
- El manual públic mostra el botó i el missatge de després, però no el que hi ha entremig, i encara ningú no ho ha provat al web real. No anul·lis mai una visita només per provar-ho.

### El web de reserva més antic

Alguns centres de salut encara no fan servir la pàgina nova de reserva de La Meva Salut. En aquest cas, La Meva Salut obre un altre web de la Generalitat, `citasalut.gencat.cat`. Les ordres són les mateixes, i l'eina
descobreix tota sola quin dels dos fa servir el teu centre. El que hi canvia:

- **Funciona en una segona pestanya.** L'eina l'obre amb el botó «Accedir» («Acceder») de la mateixa La Meva Salut, que també t'hi inicia la sessió. Quan ha acabat la tanca, tret que hi hagis de fer alguna cosa, i per al pas següent
  n'obre una de nova. Quan s'obre, Chrome pot agafar el teclat un moment, i després el terminal el recupera. L'eina no llegeix cap altra pestanya que aquestes dues.
- La llista només té els motius que l'eina sap que porten a un dia i una hora: una visita de medicina, infermeria, pediatria, odontologia o treball social, el seguiment d'una malaltia crònica, la cura d'una ferida i les injeccions.
  El web n'ofereix més, com ara vacunes, trucades, baixes laborals i el pla de medicació. L'eina només diu quines són. Envien una sol·licitud de seguida o abans pregunten alguna cosa: fes-ho tu a la finestra de Chrome.
- Si l'eina no troba la llista de visites d'aquell web, ho diu quan mostra els motius i les hores lliures. Llavors no hi reserva res, perquè no podria comprovar el resultat (codi de sortida 40).
- Mostra les hores lliures d'un dia i els altres dies lliures d'aquell mes, de dilluns a divendres, fins a dos mesos després del mes del primer dia lliure.
- **Triga més.** En aquell web res no indica quan han arribat les hores d'un dia. Per això l'eina només se'n refia quan fa 18 segons que la pàgina no canvia, i torna a esperar amb cada altre dia o mes.
- **Per a la majoria de les visites, aquell web pregunta per què la vols.** L'eina t'ho pregunta igual, al terminal. Escriu-ho amb les teves paraules, en una línia de fins a 250 caràcters. Te les torna a mostrar abans del teu «yes», i només després les escriu al requadre del web i prem el botó. No hi afegeix ni hi canvia mai cap paraula. Si al requadre ja hi ha altres paraules, o no n'hi caben tantes, l'eina no prem res, diu NOT BOOKED YET (encara no reservada) i t'ho torna a preguntar.
- Aquell web només diu el nom del professional després de reservar, i per això l'eina no te'l pot mostrar abans del teu «yes».
- L'últim botó d'allà és «Sol·licitar» («Solicitar»). L'eina el prem com a màxim una vegada, després del teu «yes», i només si la pàgina encara mostra exactament aquella visita i el nom de la mateixa persona.
  Si escrius `no`, diu NOT BOOKED sempre que aquella pàgina encara sigui oberta i ningú no hi hagi premut aquell botó, també si hi has triat una altra hora o mentrestant has fet servir la pestanya de La Meva Salut. Si tens La Meva Salut oberta en una tercera pestanya, el resultat és UNKNOWN.
- Després, l'eina mira la llista de visites d'aquell web, i no la teva agenda, on aquesta visita pot faltar. Diu BOOKED només si ara la visita és en aquella llista. Si no, el resultat és UNKNOWN, i la llista es queda oberta perquè la miris.
  El següent `salud book` també mostra aquella llista, fins i tot després de tornar a iniciar la sessió. Si llavors l'eina no la pot llegir, ho diu.
- Aquell web només accepta una visita de cada mena amb el mateix professional. Si ja en tens una, no mostra cap hora, i l'eina mostra la frase del web que ho diu (`has_visit`).
- Un programa d'IA també el pot fer servir, si ho has permès en iniciar la sessió.
- Si La Meva Salut obre un web que l'eina no coneix, l'eina s'atura i et deixa aquella pestanya a tu (codi de sortida 39).

Aquesta part es va escriure a partir del manual públic d'aquell web, i només s'ha provat en una còpia inventada. Al web real, de moment ha mostrat els motius i les hores lliures. Encara no s'ha provat de reservar-hi. Si una pàgina d'allà és diferent, l'eina s'atura (codi de sortida 8) i deixa la pestanya oberta, perquè puguis continuar tu.
Llavors escriu què hi ha vist, perquè en puguis informar: el número de la comprovació, sí o no (`yes` o `no`) per a cada cosa que busca i, si s'ha aturat en aquella primera pàgina, les línies de la pàgina que només tenen paraules d'una llista fixa que és al codi de l'eina, i més o menys quantes línies més hi ha. Aquest text no conté cap nom ni cap data. No diu quin motiu has triat, ni si tens cap visita.
Hi ha dues coses que allà no pot notar: una hora escrita d'una manera que no coneix, al costat d'altres que sí que pot llegir, i una altra persona amb el mateix nom.

### Quan alguna cosa va malament

«No active prescriptions» (cap medicació vigent) i textos semblants surten **només** quan ho diu la mateixa La Meva Salut. L'única excepció és «no past appointments» (cap cita anterior): mira els [límits coneguts](#límits-coneguts).
Cada error té el seu propi missatge a la sortida d'errors i el seu propi codi de sortida, i no mostra cap llista.

| Codi de sortida | Significat |
|---|---|
| 0 | Fet |
| 3 | No hi ha cap sessió oberta |
| 4 | La Meva Salut ha tancat la sessió |
| 5 / 6 | No està clar de qui és l'historial obert / l'historial ha canviat al d'una altra persona |
| 7 | Una sala d'espera, una comprovació, un avís, una denegació, una altra llengua o una pàgina traduïda per Chrome. L'eina s'atura i ho deixa a les teves mans |
| 8 | La pàgina és diferent de la que l'eina coneix. El missatge porta el número de la comprovació que l'ha aturada |
| 9 | El teu compte té la versió més antiga d'aquella pàgina, que l'eina encara no pot llegir |
| 10 | Un error temporal, o la pàgina ha anat massa lenta |
| 11 / 13 | S'està executant una altra ordre / ja hi ha una sessió oberta |
| 15 | S'ha aturat abans d'acabar, o has dit que no a una reserva |
| 16 / 17 | L'inici de sessió no està acabat / hi ha més d'una pestanya oberta |
| 18 | S'ha tancat la finestra de Chrome, o s'ha acabat el temps |
| 20 / 21 / 22 | No hi ha cap informe amb aquest número / l'informe no té cap document / la llista d'informes o de motius no és l'última que has vist, i per això el número pot voler dir una altra cosa |
| 23 / 24 / 25 | L'informe és una imatge / no es pot llegir amb certesa / està malmès, protegit o és massa gran. No es mostra cap valor, i l'original s'obre a la finestra de Chrome |
| 26 | L'eina no ha trobat com arribar a aquella pàgina. No vol dir que no hi hagi res per veure. En el cas de `slots`, pot ser que el teu centre no ofereixi la reserva en línia |
| 27 / 28 | Només per a programes d'IA: no has permès l'accés en aquesta sessió / la resposta és massa llarga |
| 29 | Només `inspect page`: l'estructura d'aquesta pàgina podria revelar el motiu de la teva visita |
| 30 | No hi ha cap motiu amb aquest número |
| 31 | L'hora que has demanat no surt (o ja no surt) com a lliure, o La Meva Salut ha donat una altra resposta, que es mostra. No s'ha preparat res |
| 32 | Encara no se sap si una reserva anterior es va arribar a fer |
| 33 | Ja tens una visita aquell dia a aquella hora |
| 34 | UNKNOWN: no se sap si la visita està reservada. No vol dir que no ho estigui |
| 35 | Només per a programes d'IA: hi ha una reserva a la pantalla que t'espera |
| 37 | Pot ser que La Meva Salut encara estigui enviant una reserva o una sol·licitud. Espera, o surt tu d'aquella pàgina a la finestra de Chrome, o tanca-la si és en una segona pestanya |
| 38 | No s'han pogut esborrar totes les dades temporals. Allibera espai al disc i després executa `salud status` |
| 39 | La Meva Salut ha obert en una pestanya nova un web de reserva que l'eina no coneix. Hi pots continuar tu |
| 40 | L'eina no ha trobat la llista de les teves visites al web de reserva més antic, i per això no hi reserva res |
| 41 | UNKNOWN: no se sap si la visita s'ha anul·lat, o el web encara la mostra o pregunta alguna cosa |
| 42 | L'eina no troba cap botó que segur que anul·li aquella visita, o no hi ha cap visita amb aquell número |
| 43 | L'eina no pot anul·lar a les pàgines noves de reserva de La Meva Salut |
| 44 | Una altra comunitat: el portal mostra un inici de sessió, les seves condicions o una sessió caducada. Entra-hi a la finestra de Chrome i repeteix |
| 45 | Una altra comunitat: l'eina no coneix cap camí a aquella part del portal |
| 46 / 47 | Una altra comunitat: l'eina no prem aquell botó / pot canviar alguna cosa i necessita el teu sí. No s'ha premut res |
| 48 | Només per a programes d'IA: aquell botó ja es va prémer en aquella mateixa pàgina |
| 49 / 50 | Una altra comunitat: aquell botó està desactivat o tapat, o aquella opció no existeix / la pàgina ha canviat des que la vas veure. No s'ha premut res |
| 51 / 52 | Aquella ordre no funciona al portal d'aquesta sessió / l'eina no coneix aquella comunitat |
| 53 | Una altra comunitat: EL BOTÓ ES VA PRÉMER i després alguna cosa va fallar. No se sap què ha passat. No el tornis a prémer |
| 1, 2, 12, 14, 19 | Error intern, ordre incorrecta, carpeta de sessió no segura, falta Chrome, no és macOS |

`(not found on the page)` (no trobat a la pàgina) al costat d'un camp vol dir que la pàgina no el mostrava, o que el mostrava d'una manera que l'eina no
reconeix. `WARNING: ... PARTIAL` (avís: parcial) vol dir que la llista té més pàgines de les que l'eina ha llegit o, en els informes, els diagnòstics i les notificacions, que el recompte no coincidia.

### JSON

`--json` mostra un sol objecte: `schemaVersion`, `source`, `kind`, `readAt`, `person`, `representedBy`
(el titular del compte, quan l'historial és d'una altra persona), `status` (`ok` o `empty`), `allPagesRead`, `lmsNotices`,
`limits` i `items`. En els informes també hi ha `period`, amb `from` i `to` tal com els escriu La Meva Salut. `kind` és `activePrescriptions`, `previousPrescriptions`, `upcomingAppointments`, `pastAppointments`, `reports`, `activeDiagnoses`, `inactiveDiagnoses`, `surgeryWaitingLists` o `notifications`. Una notificació té
`date`, `title`, `body`, `unread` (true o false), `linkText` (`null` si La Meva Salut no mostra cap enllaç) i `notFound`. Un camp que no s'ha trobat és `null`, i el seu nom surt al
`notFound` d'aquell element.

`salud slots` té el `kind` `bookingReasons` i `items` amb `number`, `section`, `title` i `kind` (`null` si l'eina no el coneix). Amb un número, el `kind` és
`freeSlots`, amb `reason`, `proposal` i `day`. En lloc de `status`, tots dos tenen `outcome` i `meaning`, un text breu que ho explica. `outcome` és `reasons`, `slots`, `none_online`, `professional_unavailable`,
`callback_or_request_only`, `document_request`, `too_many_pending`, `asks_questions_first`, `other_list` o `unknown_reason`, i al web de reserva més antic també `has_visit`. Tots acaben amb el codi de sortida 0. Dins de `day`, `shown` és `hours`, `none`,
`closed` (el dia no es pot triar, i per això es diu que és ple) o `outside` (l'eina no ho ha mirat). Al web de reserva més antic també hi ha `freeDays`, els dies lliures de l'últim mes que ha mirat. Si l'ordre falla, no surt res a la sortida estàndard. Per això, comprova el codi de sortida.

## Altres comunitats d'Espanya

`salud` es va fer per a Catalunya. També obre els portals públics de salut d'altres comunitats, d'una manera més senzilla: llegeix la pàgina
d'aquell portal tal com és, n'escriu el text i posa un número a cada botó. Tu dius quin botó s'ha de prémer.

> **Ningú no ha provat encara aquesta part amb un pacient de debò, en cap comunitat.** S'ha fet a partir de les pàgines, els manuals i els textos
> públics de cada portal, i s'ha provat amb pàgines inventades. Després d'iniciar la sessió, les pàgines reals poden ser diferents. Aleshores l'eina no troba una part i ho diu.

```sh
salud regions
salud login andalucia
salud open meds
salud logout
```

1. `salud regions` enumera els portals que coneix. `salud login` amb un d'aquests noms l'obre. Inicia la sessió a mà, tria la persona si pots obrir diverses històries i prem Retorn.
2. `salud open` enumera les parts d'aquell portal. `salud open meds` n'obre una, escriu la pàgina i pregunta què s'ha de prémer. Escriu un número, un número i les paraules per omplir un camp, una altra part, o només Retorn per acabar.
3. `salud meds`, `salud appointments`, `salud book` i similars també hi funcionen: obren aquella part.

| Comunitat | Ordre | Portal | Parts |
|---|---|---|---|
| Tot Espanya | `salud login nacional` | Historia Clínica Digital del Sistema Nacional de Salud | reports, labs, summary |
| Andalucía | `salud login andalucia` | ClicSalud+ | meds, appointments, past-appointments, reports, labs, summary, vaccines, waiting-lists, book, cancel |
| Aragón | `salud login aragon` | Salud Informa / Carpeta de Salud | meds, appointments, past-appointments, reports, summary, waiting-lists, book, cancel |
| Asturias | `salud login asturias` | Mi asturSalud | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| Illes Balears | `salud login illes-balears` | EspaiSalut | meds, appointments, past-appointments, reports, labs, waiting-lists, book, cancel |
| Canarias | `salud login canarias` | miSCS | meds, appointments, past-appointments, reports, labs, summary, vaccines, waiting-lists, book, cancel |
| Castilla-La Mancha | `salud login castilla-la-mancha` | Mi Salud Digital | meds, appointments, past-appointments, reports, labs, vaccines, book, cancel |
| Castilla y León | `salud login castilla-y-leon` | Carpeta del Paciente | meds, appointments, reports, summary, vaccines |
| Castilla y León, cita prèvia | `salud login castilla-y-leon-citas` | Cita previa Sacyl | appointments, book, cancel |
| Ceuta i Melilla | `salud login ceuta-melilla` | Historia Clínica Digital, INGESA | reports, labs, summary |
| Ceuta i Melilla, cita prèvia | `salud login ceuta-melilla-citas` | Cita previa INGESA | appointments, book, cancel |
| Comunitat Valenciana | `salud login comunitat-valenciana` | Historia de Salud Electrónica | reports, labs, summary |
| Extremadura | `salud login extremadura` | Centro de Salud Online | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| Galicia | `salud login galicia` | É-Saúde | meds, appointments, past-appointments, reports, waiting-lists |
| Comunidad de Madrid | `salud login madrid` | Mi Carpeta de Salud | meds, appointments, reports, labs, summary, vaccines |
| País Vasco | `salud login pais-vasco` | Osakidetza, Carpeta de Salud | meds, appointments, reports, labs, vaccines, waiting-lists, book, cancel |
| La Rioja | `salud login la-rioja` | Carpeta del Ciudadano | meds, appointments, reports, labs, summary, vaccines, book, cancel |
| La Rioja, cita prèvia | `salud login la-rioja-citas` | Cita previa Rioja Salud | appointments, book, cancel |

Un nom que acaba en `-citas` és el web de reserva d'aquella comunitat, si és un altre web amb el seu propi inici de sessió.

**El que no hi fa**

- No sap què vol dir un valor o un botó. No diu mai pel seu compte que no hi ha res, o que una visita està reservada o anul·lada: només compten les paraules del mateix web.
- No pot saber de qui és la història oberta. Mira el nom a la finestra de Chrome.
- Un botó que pot canviar alguna cosa, o que no coneix, necessita el teu `yes` cada vegada. N'hi ha que no prem mai, com ara amagar un informe, o canviar de metge o les teves dades. Això ho pots fer tu a la finestra de Chrome.
- Si una pàgina és un inici de sessió, les condicions del portal o un altre web, no hi llegeix res i t'ho deixa a tu. No resol cap comprovació de si ets una persona.
- Un PDF es llegeix amb les mateixes regles estrictes que a Catalunya. Si no n'està segura, no mostra valors.
- Els colors no es mostren, i pot faltar un signe al costat d'un valor. Alguns webs marquen només així un valor massa alt o massa baix: mira-ho a la finestra de Chrome.

**No hi són:** Navarra, que a les seves condicions prohibeix l'accés per qualsevol «mitjà no autoritzat», i una eina com aquesta ho pot ser. Cantàbria i Múrcia, perquè els seus webs
rebutgen o poden rebutjar una eina com aquesta, i ella no ho esquiva. Per als seus pacients, `salud login nacional` encara pot mostrar els documents
que aquestes comunitats comparteixen.

Llegeix les condicions del portal de la teva comunitat i decideix tu. Les d'Extremadura restringeixen la còpia del que mostra el servei, i les d'Astúries prohibeixen extreure'n el codi.

## Ús amb un assistent d'IA

`salud mcp` permet que un programa d'IA del teu Mac llegeixi el teu historial mitjançant el [Model Context Protocol](https://modelcontextprotocol.io).
No et cal el terminal. Demana alguna cosa al teu programa d'IA: obre una finestra de Chrome, **hi inicies la sessió tu, a mà**, la finestra s'amaga sola i la IA continua. Quan hagis acabat, digues-li que tanqui la sessió.

Amb aquest inici de sessió permets que qualsevol programa d'IA que hagis connectat a `salud mcp` llegeixi l'historial que hi ha obert llavors, i que et reservi visites, fins que s'acabi la sessió. Una sessió que has obert tu amb `salud login` els queda **tancada**. Per obrir-ne una des del terminal per a tots dos, i confirmar tu la persona:

```sh
salud login --ai
```

- **El que llegeix la IA surt del teu Mac.** Va a l'empresa que gestiona la IA, amb les condicions d'aquella empresa. El programa d'IA
  també pot conservar la conversa al teu disc. `salud` no en pot recuperar res.
- La IA pot demanar l'estat de la sessió, qualsevol llista que `salud` et pugui mostrar a tu, el text d'un informe i les hores lliures.
- **Pot reservar de debò una visita d'atenció primària per tu**, en dos passos: tria l'hora, i després prem l'últim botó. Al [web de reserva més antic](#el-web-de-reserva-més-antic) també hi posa el motiu, que ha de ser amb les teves paraules. També pot **anul·lar una visita**. Abans de cada una de les dues coses t'ha de mostrar exactament aquella visita, preguntar-te si n'estàs segur i esperar el teu sí, però l'eina no pot comprovar que ho hagi fet de debò.
  Normalment, els programes d'IA et pregunten abans d'un pas així: llegeix aquella pregunta, i no triïs mai que `send_booking` o `cancel_visit` estiguin sempre permesos. Un programa d'IA només pot enviar el que ha preparat un programa d'IA, una vegada, i només si torna a dir exactament aquell motiu, aquell dia i aquella hora. També la pot deixar sense enviar, si canvies d'idea. No pot enviar ni deixar mai una reserva que hagis preparat tu. Mentre hi ha a la pantalla una reserva, o una
  sol·licitud que escrius tu, l'eina rebutja qualsevol altra cosa que demani la IA, fins que s'hagi enviat o hagis marxat d'aquella pàgina amb «Sortir» («Salir») i, si has fet servir `salud book`, hagis premut Enter al terminal. L'eina no s'adona d'altres
  pàgines on continues tu a mà, com ara les preguntes de La Meva Salut sobre un motiu: no demanis res a la IA fins que hi hagis acabat. Després d'UNKNOWN, la IA t'ensenya què diuen les llistes i et pregunta si aquella visita es va reservar. Només llavors pot començar una reserva nova.
- Un programa d'IA té com a màxim uns tres minuts per a cada resposta. Amb unes 20 properes visites o més (amb menys, si La Meva Salut va lenta), la llista no s'acaba i
  la IA rep un error. `salud appointments` al terminal no té aquest límit.
- Buscar una hora lliure envia a La Meva Salut el motiu de la visita. A la IA se li diu que ho faci només per a un motiu que hagis triat tu, però l'eina no ho pot comprovar.
- No pot iniciar la sessió per tu, veure la teva contrasenya ni el teu codi, triar la persona, entrar en una sessió que has obert per a tu, mostrar un informe a la finestra, ni escriure un missatge. Si La Meva
  Salut et necessita mentre la IA llegeix, la finestra de Chrome passa al davant.
- Això ho comprova el procés de la sessió, no el programa d'IA: en una sessió que no té oberta, només diu a una IA si hi ha una sessió oberta, des de quan i quant de temps li queda.
- Les llistes no inclouen el teu nom ni el nom de la persona que representes. **El text d'un informe pot contenir el teu nom i
  números d'identificació**, i les observacions, els comentaris i les notificacions també.
- Cada resposta porta la data d'avui, els avisos, el període i si hi falta alguna cosa. Tot i així, una IA pot no dir-t'ho
  o equivocar-se en un valor. Compara qualsevol cosa important amb La Meva Salut.
- Un text del web podria intentar donar ordres a la IA. L'eina el marca com a dades, i reservar i anul·lar una visita són les úniques coses que ofereix que canvien el teu historial. Però
  no pot controlar què fa la IA amb les seves altres eines. Una IA que pugui fer servir el teu ratolí podria prémer qualsevol cosa d'aquella finestra.
- **Una IA que pugui fer servir el teu terminal no necessita aquest permís.** Claude Code o Codex, per exemple, podrien executar `salud meds` en qualsevol
  sessió oberta, igual que tu. El que els atura és la seva pròpia pregunta de permís: llegeix-la abans d'acceptar. També podrien escriure per tu el «yes» d'una reserva, o que una d'anterior ja està resolta.

Afegeix-lo una sola vegada al teu programa d'IA. Si `which salud` no mostra res, executa `npm link`, o escriu `node /full/path/to/salud-cli/dist/main.js mcp` en lloc de `salud mcp`.

**Claude Code**

```sh
claude mcp add --transport stdio --scope user salud -- salud mcp
```

**Claude Desktop**: obre Settings > Developer > Edit Config, afegeix-hi això, i després surt de l'aplicació i torna-la a obrir. No coneix les carpetes del teu
terminal. Per això, escriu-hi els camins complets: el que mostra `which node` i el del lloc on és aquesta carpeta.

```json
{ "mcpServers": { "salud": { "command": "/full/path/to/node", "args": ["/full/path/to/salud-cli/dist/main.js", "mcp"] } } }
```

**Codex**: afegeix això a `~/.codex/config.toml`. Et pregunta abans de cada lectura, i espera prou temps.

```toml
[mcp_servers.salud]
command = "salud"
args = ["mcp"]
tool_timeout_sec = 300
default_tools_approval_mode = "prompt"
```

Sense `npm link`, escriu aquestes dues línies en lloc seu: `command = "/full/path/to/node"` i `args = ["/full/path/to/salud-cli/dist/main.js", "mcp"]`.

## Límits coneguts

- Pot ser que La Meva Salut no ho mostri tot. Alguns centres no estan connectats a la seva agenda, i pot amagar sense dir-ho una
  font de cites, anteriors o properes, que no s'ha pogut carregar. Si el teu centre de salut (CAP) no fa servir el sistema nou de cites de La Meva Salut, també hi poden faltar les visites d'allà.
  Els medicaments que dispensa un hospital no surten a la llista.
- La Meva Salut pot mostrar el missatge que no hi ha res prescrit mentre la medicació encara s'està carregant. L'eina només se'l creu
  quan la pàgina ha acabat de carregar-se i el missatge s'ha mantingut durant 30 segons. Si la pàgina no s'estabilitza mai, reps
  un error temporal (codi de sortida 10), no una llista buida. Tot i així, si hi esperaves alguna cosa, mira la finestra.
- **Poden faltar informes antics.** La Meva Salut comença amb els informes dels últims dos anys. `--from` posa el primer dia al
  calendari de La Meva Salut. Aquell calendari no té caps de setmana. Per això, per a un dissabte o un diumenge l'eina agafa el divendres anterior. El
  període que indica La Meva Salut es mostra cada vegada. No se sap fins a quina data enrere té realment informes el seu servidor.
- **Medicació anterior**: només el nom i la data de finalització. Quan no en té cap per mostrar, La Meva Salut parla només dels últims 3 anys.
- **Cites anteriors**: no se sap fins a quina data enrere arriben, tret que La Meva Salut només demana les videovisites de l'últim any.
  Una eConsulta no surt a la llista, i una visita d'avui que ja ha passat encara és entre les properes. L'eina no n'obre cap, perquè La Meva Salut descarregaria de seguida el
  document adjunt. El servei i el lloc no porten cap rètol a la llista, i tots dos hi poden faltar. En una videovisita, La Meva Salut hi posa el
  professional en lloc del servei. Per això aquestes línies surten tal com són.
- La Meva Salut tria ella mateixa el títol d'algunes visites, anteriors i properes, i un títol pot dir una especialitat diferent de la que té la visita: refia't més de la línia del servei.
- **Properes cites**: l'eina les obre una per una per llegir-les. Els documents adjunts, les altres persones que hi participen i altres textos no es mostren: una línia
  t'avisa que hi ha més informació a la finestra de Chrome (`moreInWindow` al JSON). Pot ser que La Meva Salut descarregui el document quan s'obre la visita.
- La Meva Salut pot afegir algunes coses a una visita o una prescripció oberta un moment més tard, com ara l'adreça, un document adjunt o l'última dispensació. L'eina les espera
  uns sis segons, a cada visita, i per això una agenda llarga triga una estona. «Not found» (no trobat), «-» o que no hi hagi cap línia sobre un document, doncs, també poden voler dir que La Meva Salut ha trigat més que això, o que no ho ha pogut carregar.
- Un bloc o una fila que l'eina no coneix d'una prescripció oberta, i una línia de més a la seva targeta o a la targeta d'una visita, no es mostren: una línia t'avisa que hi ha més informació
  a la finestra de Chrome (`moreInWindow`). Un text que La Meva Salut posés en un altre lloc d'una prescripció oberta o d'una targeta passaria desapercebut. També passaria desapercebuda una línia de més a la targeta d'una visita que no hi mostra cap lloc.
- **No es llegeix mai**: el format, el tipus de tractament i el número d'una prescripció, el grup i el codi del professional, com contactar amb el centre d'una visita, ni què es pot fer amb una visita, com ara canviar-la.
- A la medicació anterior i a les cites anteriors s'hi arriba amb els enllaços de La Meva Salut. Quan no té cap cita anterior per mostrar, La Meva Salut treu aquell apartat de l'agenda i no en diu res. Llavors l'eina
  diu que no en mostra cap. Passa el mateix si no s'han pogut carregar, o si totes eren per vídeo, i per això una nota sota la resposta ho diu cada vegada.
- La Meva Salut escriu el centre i el servei d'un informe com un sol text, i anomena l'informe per la seva descripció o, si
  no en té, pel seu tipus. L'eina mostra tots dos textos tal com són, i no els separa ni els classifica.
- **Els missatges d'eConsulta no es llegeixen.** La Meva Salut els mostra dins d'un marc que pertany a una altra aplicació. Segons el seu codi públic, si la càrrega
  falla, aquell marc queda en blanc, sense cap error. Per això l'eina no podria distingir un error de «no hi ha missatges». No se sap si obrir-lo marca alguna cosa com a llegida. Llegeix-los a La Meva Salut.
- Les pantalles antigues que es mostren dins d'un marc i la versió aranesa del web no es llegeixen. Si la medicació
  o les cites ocupen més d'una pàgina, només es llegeix la primera, amb un avís. Dels informes, dels diagnòstics i de les notificacions es llegeixen totes les pàgines, i es compara
  el recompte amb el total que diu La Meva Salut.
- Un número vol dir l'informe que és en aquell lloc de l'última llista que has vist, amb `--from` o sense. L'eina torna a posar el mateix primer dia abans d'obrir-ne un. Si la llista ha canviat, l'eina no obre res. Dos
  informes amb la mateixa data, títol i centre només es poden distingir pel lloc que ocupen.
- `salud reports 1` no té `--json`. Un nom que ocupa més d'una línia, amb el valor a mitja alçada entre dues d'aquestes línies,
  només es mostra si l'espai o les línies de la taula que té al voltant deixen clar que és una sola fila. Llavors el valor surt en una línia pròpia
  entre les línies del seu nom, amb una línia en blanc abans i després de la fila. Si no, l'informe es rebutja, encara que una persona
  sí que l'entendria.
- En proves amb informes inventats, es rebutja més o menys un de cada 12 informes amb una sola taula simple, un de cada sis amb diverses taules una sota
  l'altra, i més de la meitat dels que tenen taules de costat. Si els resultats estan en lletres més grans o més petites que la resta, també és
  més probable que es rebutgi.
- L'eina no pot distingir dues cel·les si el fitxer les escriu com un sol text, o si una sola instrucció del fitxer les escriu
  gairebé sense espai entremig. Les proves fan servir informes inventats. Per això, una disposició que no surti en cap d'ells encara podria
  mostrar-se malament. Un valor que és més o menys a mig camí entre dos encapçalaments, o entre les línies de dos noms, es queda més o menys a mig camí: mira
  l'original. Les dates, les hores i els nombres enters petits es reconeixen com a encapçalaments. Amb altres nombres com a encapçalaments, com ara «1/10», «0,5» o «2000», el valor manté el seu ordre, però
  pot quedar més a prop de l'encapçalament del costat que del seu.
- Un PDF que descomprimit ocupa centenars de megabytes pot fer acabar l'ordre amb un error de Node.js en lloc d'un missatge clar. En aquest cas no es mostra cap valor.
- La pàgina de La Meva Salut no té res que marqui un informe com a llegit. No se sap si el seu servidor anota que n'has obert un; dona per fet que sí.
- **Hores lliures**: només els motius que porten directament a un dia i una hora. La pàgina pot anar lenta: una cerca pot trigar dos minuts o més, i al [web de reserva més antic](#el-web-de-reserva-més-antic) l'eina obre una pàgina unes quantes vegades per a una sola visita.
  L'assistent d'IA de La Meva Salut no s'obre mai, perquè pot reservar tot sol.
- **Notificacions**: mostrar-ne la llista no en marca cap com a llegida, pel que es veu al codi públic de la pàgina de La Meva Salut. Allà, una notificació
  només es marca quan es prem, o amb el botó que les marca totes. L'eina no prem ni l'una cosa ni l'altra: dins del contingut d'aquella pàgina, el seu codi només pot prémer el botó de
  la pàgina següent. No se sap què anota el servidor de La Meva Salut quan s'hi entra, a part del seu registre d'accessos habitual.
- **Diagnòstics i llistes d'espera**: en un diagnòstic inactiu La Meva Salut escriu «inactiu des de», però el codi públic de la pàgina hi posa el primer dia del diagnòstic. No el prenguis pel dia en què es va acabar. La data orientativa d'una llista d'espera no és una cita.
  Un compte que per a això té les pàgines més antigues de La Meva Salut rep el codi de sortida 9.
- La llista de notificacions dona el dia, però no l'hora. Només mostra un enllaç si porta fora de La Meva Salut, i
  mostra el text que hi posa La Meva Salut, no pas on porta.
  No se sap fins a quina data enrere arriba. L'eina primer obre la teva agenda i des d'allà continua amb la campaneta. Per això La Meva Salut també pot
  registrar que has entrat a la teva agenda. Alguns comptes tenen una pàgina més antiga de notificacions, i una línia al menú del perfil en lloc de la campaneta. L'eina no pot llegir aquella pàgina (codi de sortida 9) i
  no l'obre tota sola, perquè no se sap què marca com a llegit. `salud notifications --window` te l'obre.
- La Meva Salut registra el que llegeixes com un accés teu, com qualsevol altre.

## La teva privacitat

- Chrome comença amb un perfil nou, buit i temporal. El Chrome que fas servir cada dia no es toca.
- Fins que no prems Enter al terminal, l'eina no envia **res** a aquella finestra de Chrome. Per això no pot veure com
  inicies la sessió. Una prova comprova que no s'envia ni un sol byte. Si la finestra l'ha obert el teu programa d'IA, ningú no prem Enter: llavors l'eina demana a Chrome, un cop per segon, quina mena de pàgina hi ha oberta, i no en toca cap fins que has passat l'inici de sessió de La Meva Salut.
- No llegeix mai galetes, emmagatzematge, testimonis d'accés (tokens) ni l'historial de navegació. No crida mai la interfície privada del web. Quan has
  premut Enter, demana a Chrome les adreces de les pestanyes obertes, i només en guarda de quina mena de pàgina es tracta, com ara «login page» (pàgina d'inici de sessió).
- Per llegir un informe, un petit fragment del codi de l'eina s'executa dins de la mateixa pàgina mentre arriba l'informe ([`catchFile`](src/agent.ts)):
  normalment uns quants segons, com a màxim 40. Només agafa el PDF de la memòria, o l'obre en una pestanya nova, i evita que es desi. A partir del primer informe, aquella finestra de Chrome no desa cap
  fitxer, ni tan sols un que demanis tu, fins que s'acaba la sessió. Un fitxer que hi hagis desat abans és a la carpeta temporal i **s'esborra amb ella**: abans, mou-lo a un altre lloc.
- L'eina no escriu cap dada de salut al disc i no envia res a ningú més que a La Meva Salut i, si el teu centre el fa servir, al web de reserva més antic. No té telemetria ni cap registre.
  Segons el seu codi públic, les pàgines de La Meva Salut també posen en marxa un servei d'analítica extern (Piwik PRO), com fan a qualsevol navegador. No se sap què
  registra, i pot dependre de la teva resposta a l'avís de galetes. El mateix Chrome
  té una memòria cau dins del perfil temporal, a `~/Library/Caches/salud-cli`, que s'esborra quan la sessió
  s'acaba. Després d'una fallada o d'un tall de corrent, l'esborra la següent ordre `salud`. Si no es pot esborrar, l'eina ho diu (codi de sortida 38).
- El teu terminal pot conservar el que s'hi ha escrit, i es pot tornar a veure desplaçant-se amunt.
  També desa les ordres que escrius, a `~/.zsh_history` i `~/.zsh_sessions`. Si els escrius a l'ordre, com a
  `salud book 4 2033-01-05 09:30`, això inclou el número del motiu, el dia i l'hora. `salud logout` no ho esborra.
- Si la sessió s'acaba perquè s'esgota el temps o perquè tanques Chrome, l'eina no prem «Tancar sessió». Les dades d'inici de sessió s'esborren
  amb el perfil, però no se sap quan La Meva Salut dona la sessió per acabada al seu costat. Fes servir `salud logout` sempre que puguis.
- **Altres programes que s'executen amb el teu usuari de macOS poden fer servir una sessió oberta.** Podrien demanar a l'eina les mateixes
  llistes que tu, o llegir el perfil temporal. macOS no separa els programes d'un mateix usuari. Tanca la sessió quan
  acabis, i no facis servir l'eina en un ordinador que no sigui de confiança.

## Informar d'un problema

`salud inspect meds` només mostra noms d'etiquetes HTML, rols, recomptes i rètols d'una llista fixa que és al codi de l'eina. Qualsevol
altre text es converteix en `(text hidden)` (text amagat). Els recomptes encara poden revelar quantes prescripcions, cites o informes tens,
si el primer element té observacions o una última dispensació, i quins informes tenen una imatge. Llegeix el resultat abans de compartir-lo, i no comparteixis mai el que mostren
`meds`, `appointments`, `reports`, `notifications`, `slots` o `book`. L'única excepció són les línies del final de `slots` i `book` de les quals la mateixa eina et demana que informis. Comencen per `check` i un número.

Per a `previous-meds`, `past-appointments`, `notifications` i `booking`, l'eina prem l'enllaç de La Meva Salut cap a aquella
pàgina, i no hi obre res: prémer una notificació, per exemple, la marcaria com a llegida. `salud inspect page` no prem
absolutament res: abans, obre tu la pàgina. Una pàgina que pertany a un altre web només surt com un marc que no es pot llegir.
Quan has triat un motiu de visita, es rebutgen totes les pàgines de reserva excepte el calendari, perquè la seva estructura tota sola podria
revelar el motiu. Si el web de reserva més antic és obert en una segona pestanya, `salud inspect page` mostra aquella, sense el primer pas del formulari.

Si la finestra de Chrome es queda en blanc durant més de mig minut, tanca-la i torna a executar `salud login`.

Si `login` s'atura en una pàgina de La Meva Salut i t'ho ofereix, escriu `inspect` en lloc de prémer només Enter. Llavors la finestra es queda oberta
només per a `salud inspect`; les ordres que llegeixen el teu historial no funcionen.

## Què s'ha provat

| | Portal inventat (automàtic, Chrome real) | Web real |
|---|---|---|
| Iniciar la sessió a mà, i després trobar la pestanya i la persona | sí | sí, 24 de desembre de 2026, un compte, en català |
| Obrir les dues pantalles (medicació i agenda) i `inspect` | sí | sí, el mateix dia. Aquell compte té la versió nova de totes dues |
| Llegir una prescripció o una cita, camp per camp | sí | **encara no** |
| Medicació anterior i cites anteriors | sí | **encara no** |
| `inspect reports` | sí | sí, el mateix dia |
| `inspect` per a les altres pàgines, i `inspect page` | sí | **encara no** |
| La llista d'informes, i llegir-ne un | sí, amb PDF inventats | **encara no** |
| Informes a partir d'un dia anterior (`--from`) | sí | **encara no** |
| La llista de notificacions | sí | **encara no** |
| Diagnòstics, i llistes d'espera per a una operació | sí | **encara no** |
| Hores lliures | sí | **encara no** |
| Reservar una visita, i trobar-la a l'agenda | sí, enviada per l'eina, per un programa d'IA i per una persona inventada | **encara no**. No facis mai una reserva només per provar-ho |
| `salud mcp`, amb un client MCP real | sí | **encara no**, i no s'ha provat dins de Claude Code, Claude Desktop ni Codex |
| Tancar la sessió, inclosa la pregunta del mateix web | sí | sí, el mateix dia |
| Els portals de les altres comunitats | sí, amb pàgines inventades a partir dels seus textos públics | **encara no**, en cap. No reservis ni anul·lis mai una visita només per provar-ho |
| Sessió caducada, sala d'espera, castellà | sí | **encara no** |
| Comptes que encara tenen les pàgines més antigues de La Meva Salut (agenda, notificacions) | sí | **encara no** |
| El web de reserva més antic: hores lliures i reservar una visita | sí, en una còpia inventada feta a partir del seu manual públic | **encara no**. No facis mai una reserva només per provar-ho |
| El web de reserva més antic: anul·lar una visita | sí, a la mateixa còpia inventada, amb tres suposicions de com pregunta si n'estàs segur | **encara no**. No anul·lis mai una visita només per provar-ho |

Les parts que llegeixen una sola prescripció o cita, els informes, els diagnòstics, les llistes d'espera, les notificacions, les hores lliures i la reserva es van escriure a partir del codi públic de les pàgines de La Meva
Salut. Fins que algú no les hagi comparat amb un historial real, comprova al web el que mostra l'eina.

## Desenvolupament

```sh
npm run check
```

Comprova els tipus i el lint i executa les proves. Necessita Chrome i triga més o menys un quart d'hora.

Les proves executen les ordres reals i el Chrome real contra un portal inventat amb persones inventades
([test/portal.ts](test/portal.ts)). No desenvolupis mai amb el teu propi historial mentre un assistent d'IA ho veu.

- [src/cli.ts](src/cli.ts): les ordres i els missatges
- [src/daemon.ts](src/daemon.ts): el procés en segon pla que controla Chrome i el sòcol privat
- [src/lms.ts](src/lms.ts): els passos pel web; [src/agent.ts](src/agent.ts): l'únic codi que s'executa dins de les seves pàgines. El seu `press` és l'únic lloc
  on es prem alguna cosa. [src/older.ts](src/older.ts) és el mateix per al web de reserva més antic. Tots dos rebutgen qualsevol control que pugui enviar, reservar, anul·lar, marcar com a llegit o pujar fitxers, menys l'últim botó d'una reserva preparada i els dos que anul·len la visita que has triat ([test/guard.test.ts](test/guard.test.ts))
- [src/portal.ts](src/portal.ts): els mateixos passos per a totes les altres comunitats; [src/page.ts](src/page.ts): llegeix i prem dins de les seves pàgines;
  [src/regions.ts](src/regions.ts): quins botons necessiten un sí; [src/regions/](src/regions): un fitxer petit de dades per a cada portal
- [src/pdf.ts](src/pdf.ts): converteix un PDF en línies de text, o el rebutja. Fa servir [pdf.js](https://github.com/mozilla/pdf.js), de
  Mozilla, en una versió exacta. L'eina el modifica a la memòria mentre el carrega, perquè s'aturi allà on endevinaria o se saltaria
  alguna cosa (`PATCHES`)
- [src/mcp.ts](src/mcp.ts): el que pot demanar un programa d'IA. Fa servir
  l'[SDK d'MCP](https://github.com/modelcontextprotocol/typescript-sdk) oficial, en una versió exacta. Aquests dos són els únics paquets que l'eina necessita per funcionar
- [src/labels.ts](src/labels.ts): tots els textos en català i castellà que l'eina busca

Mira [CONTRIBUTING.md](CONTRIBUTING.md) abans de canviar res, i [SECURITY.md](SECURITY.md) per informar d'una vulnerabilitat (aquests dos fitxers i els avisos de tercers només són en anglès).

## Llicència

[MIT](LICENSE). El treball d'altres persones consta a [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). La Meva Salut i els seus textos pertanyen a la Generalitat de Catalunya i al CatSalut, que no tenen res a veure amb aquesta eina.
