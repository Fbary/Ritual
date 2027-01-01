# Ritual

Prototipo mobile: arena circolare in cima a un pilastro altissimo, ondate di nemici, si gioca in orizzontale.

Grammatica dei colori (`src/data/palette.js`): viola = il giocatore e ciò che è suo (arma, energia, teschio, scudo, pulsanti, il dio, il mercante alleato);
rosso = i nemici e i loro preavvisi; arancio, azzurro e giallo = fuoco, ghiaccio e tuono (l'azzurro anche per i fulmini che annunciano i nemici).

- `index.html` — markup della pagina; carica `css/style.css`, Three.js r128 (`vendor/`) e il modulo `src/main.js`
- `src/` — il gioco in moduli ES, diviso per sistema: ogni file importa ciò che usa ed esporta ciò che offre.
  `src/main.js` è il punto d'ingresso: importa tutti i moduli, crea i sistemi e avvia il loop.
  - `src/core/game.js` — registro `game`: i sistemi creati in `main.js` (`game.input`, `game.hud`, `game.menu`, ...)
    e lo stato condiviso della partita (`game.state`, `game.hp`, `game.shake`, `game.hitstop`, ...)
  - `src/core/events.js` — bus degli eventi (`game.events`): uccisioni, colpi, level up, favor... la vibrazione, il punteggio
    e i drop reagiscono agli eventi invece di essere chiamati a mano. `runStart` a inizio partita e `runEnd` alla fine, con il riepilogo
    (`game.js` `runStats()`: morto o caduto, archetipo che ha ucciso, tagliato, livello, ondata, uccisioni, durata, coin, arma): la base per achievement e salvataggi
    L'elenco degli eventi con ciò che portano è `EVENTS`: iscriversi a un nome che non c'è dà errore. `enemyKilled`, `enemyFell` e `bossDefeated` dicono anche chi è stato
    (`by`: arma, mossa, elemento; `byOf` in `combat/Hit.js`): una caduta è di chi ha spinto per ultimo, una morte di chi ha colpito per ultimo
  - `src/core/save.js` — profilo salvato nel browser (`ritual.profile`): richieste, campioni, statistiche di sempre. Ha una versione (`VERSION`, `MIGRATIONS`);
    si scrive a fine partita, a ogni sblocco e quando la pagina va in secondo piano. Un salvataggio illeggibile si mette da parte e si riparte da capo
  - `src/progression/Progress.js` — God's Requests (achievement) e God's Champions: ascolta gli eventi che le righe di `data/codex.js` chiedono, conta, salva
    e annuncia `requestDone` / `championDefeated`. Un achievement nuovo è una riga (`on`, `goal`, `when`, `best`, `perRun`, `reset`: esempi nel file)
  - `src/core/systems.js` — registro dei sistemi: ogni effetto o sistema (particelle, pickup, proiettili, scie, tempeste, teschio...)
    si registra da solo con `system({name, phase, order, update, reset})`; `update.js` (solo l'ordine dei passi di un fotogramma: player, ondate, nemici, `collide.js`, modelli, `followCamera.js`) li aggiorna per fase (`fx`, `projectiles`, `post`),
    il loop di `main.js` quelli in tempo reale (`ui`, `realtime`) e il reset della partita li ripulisce tutti. Un effetto nuovo è un file solo
  - Nessun ciclo di import tra i moduli: ognuno dipende solo da quelli più in basso (`player-health.js` riceve il colpo dal bus, evento
    `playerDamaged`; i drop dei nemici, cuori compresi, sono in `progression/pickups.js`; `startGame` e `showMenu` sono in `game.js`)
  - Danno: ogni colpo è un `Hit` (`combat/Hit.js`) risolto da `resolveHit`, anche la bruciatura e i Bolt del tuono (`element: 'fire' / 'lightning'`).
    Il `Hit` porta `dmg` (di base la statistica `dmg` di chi colpisce, 1), `stun`, `kb` ed `element`; `Enemy.hurt` toglie `dmg`, usa lo stordimento e la
    spinta dell'archetipo (`stun`, `kbTaken` in `data/archetypes.js`, di base `HURT_STUN` e 1) e manda in carbone chi muore di fuoco.
    `addHitMod(fn)` aggiunge un modificatore ai colpi a segno (le pozioni lo usano; le passive future pure). Il livello di fuoco, gelo e tuono
    è quello del loro favor (`combat/elements.js`, `elementLevel`). La forma del corpo per gli effetti attaccati (stelline, fiammella, brina,
    scosse, saette, carbone, ghiaccio) è in `data/bodies.js` (`e.body`); `e.rejects(stato)` dice se un nemico rifiuta uno stato o lo stordimento
  - Setup per nemici grandi e boss (nessun boss ancora: solo la struttura). Ogni archetipo può dichiarare in `data/archetypes.js`:
    `scale` (taglia: modello, raggio del corpo e pezzi tagliati), `radius`, `wave: false` (mai nelle ondate casuali), `boss` (eventi `bossStart` /
    `bossDefeated`), `phases` (soglie della vita rimasta: `Enemy.onPhase(n)` ed evento `enemyPhase`), `immune` (stati rifiutati), oltre a `dmg`,
    `stun`, `kbTaken`, `body`. Collisioni e controlli dei colpi (archi, rettangoli, aree del martello, onde, tempeste, frecce, sfere, giavellotto,
    schizzi di fuoco e gelo, Bolt) aggiungono `e.reach`, quanto il corpo è più largo del normale. `e.maxHp` e `e.hpFrac` per una futura barra della vita.
    Ondate speciali in `data/waves.js` (`SPECIAL_WAVES`: al numero `at` o ogni `every` ondate, con `id`, `banner`, `intro`); eventi `waveStart` e `waveCleared` con `{wave, id}`
  - `src/core/StateMachine.js` — macchina a stati: un comportamento è una tabella `{nome: {t, then, enter, update, exit, ...}}`.
    `go(nome, t)` cambia stato (uscita, ingresso, timer), uno stato sconosciuto dà errore; `update` restituisce lo stato seguente o, finito il timer `t`, si passa a `then`.
    I nemici a stati dichiarano `static STATES` e `animate()`: il giro di ogni fotogramma (timer, player fuori gioco, stordimento, movimento, camminata, bordo)
    è in `Enemy.step`; da fuori (parate, scontro di lame, colpi, spinte, disgelo) lo stato si cambia con `e.go(...)`. Uno stato con `air: true` (salto dello Slime) si muove da sé e va fino in fondo
    Uno stato può finire a un istante invece che dopo una durata (`until`, un numero o una funzione): `advance(orologio)` porta avanti la macchina, anche di più stati in un fotogramma
    La usano anche la regia delle ondate (`WaveDirector`: idle, pause, spawning, fighting, merchant) e la visita del mercante (`Merchant`: off, arrive, open, leave): stato in `phase`, si cambia con `go(...)`
    e il player (`src/entities/playerStates.js`: free, arming, teeter, dead, fall): stato in `P.act`, si cambia con `P.go(...)`; `P.st` resta dove si trova (`ground`, `dead`, `fall`), come `e.st` nei nemici
  - `src/core/juice.js` — impatto: `shake(v)`, `hitstop(v)`, `setImpact(stop, shake)`, `slowmo(t, scala)`; nessuno scrive più quei valori a mano
  - `src/input/` — `Input` (stick virtuale, tastiera, mouse, gamepad), `GamepadNav` (menu col pad), `Haptics` (vibrazione e rumble)
  - `src/ui/` — `Hud`, `MenuScreen` (Start Ritual, God's Champions, God's Requests, Exit, Debug), `ListPanel` (liste scorrevoli del menu), `FavorPanel` (le schede arma hanno in cima una fascia: viola "Primary · Tap" per la mossa al tocco,
    scura "Secondary · Hold" per quella tenuta, con il bordo dello stesso colore e in fondo la stellina del lampo della secondaria (fx/secondaryFlare.js); `move` in `data/favors.js`), `GameOverScreen`, `ScreenFx`, icone pixel-art,
    `DebugPanel` ("Debug" in alto a destra nel menu: arma e livello di ogni favor, poi `startDebug` in `game.js` fa partire una partita normale già con quelli; le righe nascono da
    `data/favors.js`, la scelta resta salvata, e la partita non conta per richieste, campioni e statistiche: `game.debugRun`),
    `PauseMenu` (icona in alto a sinistra, al centro solo Resume; anche Esc / P, Start del gamepad, e da sola quando si esce dall'app): in pausa `main.js` disegna soltanto
  - `src/entities/` — `Entity` (base di tutti i personaggi), `Player`, modelli (`models.js`: slime, scudo, armi, pose; `foes.js`: Fighter, Archer, Knight, Sorcerer); `enemies/`: `Enemy` e un file per
    archetipo (`Fighter`, `Archer`, `Knight`, `Slime`, `Sorcerer`) che ridefinisce IA, stile di morte e parate; `pool.js` è la lista dei nemici
    in gioco (la legge chiunque senza importare gli archetipi), `registry.js` li crea e riusa, `arrows.js` le frecce (anche quelle respinte dalle armi)
    Il player ha un modello suo (`hero.js`): low poly faccettato (prismi, scatole smussate, cunei), avambracci sottili, mani grandi,
    ginocchiere, stivali, spallaccio viola; stessi pivot del modello a cubi, quindi stesse animazioni e armi. In più ha lo snodo del ginocchio
    (`shinL`/`shinR`) e del gomito (`foreL`/`foreR`, `ELBOW`; l'arma è nella mano destra, sotto il gomito): a 0 il modello è quello di sempre.
    Ucciso da un'arma da taglio (`cutByWeapon` in `player-health.js`: spada di Fighter o Knight, non frecce) è diviso all'anca:
    le gambe restano e cadono, il busto vola via perdendo sangue e si posa a terra.
    Fighter, Archer e Knight (`foes.js`) sono nello stesso stile, con gli stessi pivot: brigante col cappuccio e la maschera,
    arciere biondo col gilet di cuoio e la faretra, cavaliere in armatura con elmo a secchio e pennacchio azzurro.
    Freccia respinta (da qualunque attacco o dal giavellotto): con `ARROW_REFLECT_BACK` torna indietro al mittente invertita di 180°,
    sulla stessa traiettoria fino al punto da cui è partita, qualunque sia l'angolo d'impatto (spento: rimbalzo a specchio sull'arco del colpo).
    Sorcerer (`Sorcerer.js`, bianco e rosso come la grammatica nemica — sacerdote della luce contro il campione dell'oscurità: tunica lunga,
    mantellina, cappello a punta, maniche a campana; bolla di luce bianca con gli spigoli rossi; sfera col nucleo rosso e l'alone bianco): ranged magico, sempre in cast.
    Piantato prepara una sfera d'energia tra le mani (`SO_CAST`, linea di mira rossa come l'arciere, mira bloccata negli ultimi `SO_LOCK`),
    la scaglia (lenta, `ORB_SPEED`), poi fa qualche passo (`SO_STEP_T`) allontanandosi se il player è più vicino di `SO_NEAR` e ricomincia.
    Scudo a bolla (`SO_SHIELD_R`): il primo colpo di qualunque tipo (anche colpo d'elsa, imparabili, freccia respinta) non fa danno,
    la bolla scoppia e lui si teletrasporta lontano dal player (`SO_TP_DIST`); la bolla si riforma dopo `SO_SHIELD_T`. Congelato, la bolla non lo protegge.
    Il colpo che rompe la bolla non lascia niente: per `SO_WARD` secondi ignora danno, spinte e stati (stordimento, gelo, Bolt), così ricompare fermo.
    Ucciso: tagliato a metà come il Fighter (la gonna della tunica, `userData.lower`, resta con le gambe; il busto vola via), il cappello
    (`m.hat`) schizza in alto girando e ricade dritto sulla tesa (`launchPiece(..., flat)`), sangue dal taglio e macchia a terra.
    La sfera non si respinge: nessun attacco fisico delle armi (fendenti, colpo d'elsa, giavellotto…) riflette l'energia, si schiva e basta.
    (`turnOrb` resta per eventuali poteri magici: rimandata torna al mittente, viola, più veloce.)
    Lo Slime è una goccia di gelatina faccettata e traslucida col nucleo scuro dentro; le tre colature alla base si animano da sole
    (`Slime.animDrips`): ondeggiano sfasate, si spandono in carica, si ritirano e pendono in volo, schizzano in fuori all'atterraggio.
    Gelatina a terra (`src/fx/goo.js`): mentre saltella lascia una scia di macchioline che svaniscono, all'atterraggio del salto una macchia;
    alla morte le tre colature si staccano e volano via come gocce che si spiaccicano intorno, separate, con un lampo di scintille verdi
    additive, e la macchia che resta sotto (quella che il teschio assorbe) è di gelatina (`splatColor`).
  - `src/weapons/` — armi del player: `Weapon` (due mosse — primaria al tocco, secondaria tenendo premuto —, cooldown,
    statistiche di base, aspetto pronta/in ricarica) e `Attack` (una mossa: tempi, colpo, posa, movimento proprio, effetti).
    I favor dell'arma scrivono il livello per mossa (`weapon.setLevel('primary' | 'secondary', n)`, `move` in `data/favors.js`);
    Ogni mossa è una tabella di fasi (`static PHASES`, in `Attack.js` i campi): fin quando dura (`until`), dove porta (`then`), se la lama incrocia le altre (`clash`),
    se comanda il movimento (`drive`), dove si va se il player è interrotto (`stop`). I colpi di lama della combo condividono `BLADE_PHASES`; `Attack.strike` è il colpo con danno su un'area.
    La combo è a stati in `Weapon` (`chain`: off, strike, broken, grace).
    I livelli stanno in `src/data/weaponLevels.js`: una riga per livello con la scheda (`name`, `desc`) e i valori che cambiano (`set`), sommati a quelli prima;
    la mossa legge i suoi con `weapon.tier(move)`. Per ritoccare o aggiungere un livello si cambia solo la sua riga (`lv` / `bashLv` / `javLv` / `spinLv`: scorciatoie per i test).
    `Sword`: fendente (`SwordSlash`) e colpo d'elsa (`PommelBash`, scatto in avanti che spinge). Il favor Sword (5 livelli, `Sword.lv`) la potenzia:
    fendente ampio, rovescio, rovescio ampio, chiusura (affondo rapido e frontale: rettangolo davanti come l'affondo della lancia, `inRect`,
    lungo `FIN_RANGE`, mezza larghezza `FIN_W`), chiusura più lunga con un'onda d'urto stretta (`GALE_ARC`). Combo: un tocco dopo `COMBO_AT` del colpo
    (o entro `COMBO_GRACE` dalla fine) concatena il colpo successivo senza aspettare il cooldown (`Sword.chainOpen`); il tenuto a metà
    combo la chiude con il colpo d'elsa. I colpi con un seguito spingono poco, la chiusura molto.
    Il favor Pommel (3 livelli, `Sword.bashLv`) potenzia il colpo d'elsa: scatto più lungo, impatto più forte, arco ampio davanti che respinge le frecce.
    `Spear`: affondo (`SpearThrust`, rettangolo lungo e stretto davanti) e, tenendo premuto, il giavellotto d'energia (`SpearThrow`, solo spinta).
    Il favor Spear (5 livelli, `Spear.lv`) la potenzia: affondo lungo, raffica (`SpearFlurry`, affondi rapidissimi in un arco stretto:
    area di danno che colpisce ogni `FLURRY_TICK_EVERY` affondi, 4 affondi = 2 colpi), raffica lunga (6 = 3), spazzata con danno come terzo colpo
    (`SpearSweep`, kind `sweepStrike`: arco largo davanti, il player resta fermo, infusa), e al livello 5 la spazzata manda anche un'onda
    d'urto in avanti, frontale e più stretta dell'arco (`fx/gale.js`, `SWEEP_GALE_ARC`/`SWEEP_GALE_LEN`); il player resta sempre fermo.
    Il giavellotto (secondario): posa propria (lancia alzata sopra la spalla, con il bagliore della secondaria: non si confonde
    con l'affondo), si carica da fermi e al lancio si rincula all'indietro (`JAV_RECOIL_T`/`JAV_RECOIL_V`, a ogni livello: lancio in avanti e
    spostamento insieme; arrivando al bordo si barcolla), vola dritto per `JAV_RANGE` (20 m, anche sopra il vuoto oltre il bordo), solo spinta come il colpo
    d'elsa (`Enemy.shove`), respinge le frecce, mira assistita entro `JAV_HOME_ARC`. Senza favor si ferma sul primo nemico e lo spinge via.
    Il favor Javelin (3 livelli, `Spear.javLv`): il primo colpito resta stordito per `JAV_STUN` (stato `Stunned`, `combat/status/Stunned.js`:
    nessun controllo, non para, stelline sulla testa) · trapassa: il primo spinto e stordito, gli altri sulla linea solo spinti · a fine volo
    esplode in un'onda circolare di `JAV_BURST_R` (`makeGale` con `radial`) che non riprende chi il giavellotto ha già spinto.
    La combo (tocco dopo `COMBO_AT`, finestra `COMBO_GRACE`, tenuto che la chiude con la secondaria) sta in `Weapon`: ogni arma dichiara
    `combo` (i colpi del primario) e `steps` (quanti sono sbloccati).
    `Hammer`: colpo a terra (primario, `HammerStomp`: carica sopra la testa e schianto davanti, area circolare decentrata in avanti;
    si para come gli altri primari; spinta fortissima se parato o preso dallo scudo, ridotta (metà) se va a segno; lento, fa tutto il tempismo) e giro a 360° (secondario, `HammerSpin`:
    nessun danno come colpo d'elsa e spazzata, spinge via tutto attorno a ogni passaggio della testa, respinge le frecce, ci si muove girando;
    a terra la scia `fx/spinTrail.js` sfuma dietro la testa, in senso orario). Una mossa può avere il suo cooldown (`Attack.cooldown`).
    Il favor Hammer (5 livelli, `Hammer.lv`) potenzia il colpo a terra: area più grande, una scossa che colpisce più avanti 0.2 s dopo
    (area più piccola, chi era già stato colpito prende un'altra botta), scossa più grande, una seconda scossa ancora più avanti, seconda scossa più grande
    (le scosse restano più piccole della prima area). Le scosse contano come secondo e terzo colpo per le infuse (`hitIdx`, letto da `combat/infusion.js`).
    Ogni area lascia a terra una crepa (`fx/crack.js`) che sfuma. Il favor Spin (3 livelli, `Hammer.spinLv`) potenzia il giro: più ampio, poi due e tre giri di fila con la stessa pressione.
    A due mani (`twoHanded`): lo scudo va sulla schiena e para solo da dietro (`Player.mountShield`).
    Ogni arma appende la sua mesh alla mano del modello (`m.sword`) e la mostra con `show()`. Il player chiede all'arma impugnata (`P.equip`),
    il resto del gioco non sa quale sia
  - `src/data/` — `tuning/` (parametri di gioco, un file per argomento: `combat.js` colpi condivisi, `player.js`, `enemies.js`, `weapons.js`, `elements.js`, `merchant.js`), `archetypes.js` (vita, carica del teschio, coin per archetipo),
    `favors.js` (schede dei favor), `shop.js` (cosa vende il mercante: scheda, prezzo, effetto), `codex.js` (Campioni e Requests: regole, per ora segnaposto), `weapons.js` (armi scelte al primo tocco del teschio), `weaponLevels.js` (livelli delle mosse delle armi: scheda e valori), `waves.js` (ondate fisse e casuali)
  - `src/combat/` — `Hit` e `resolveHit` (ogni colpo passa da qui: immune → parato → subito), `Stats` (statistiche con
    modificatori), `status/`: stati temporanei (`Frozen`, `Wrath`, `Chilled`: Freeze, rallenta del 50% e una seconda applicazione chiude nel blocco di ghiaccio `Frozen`, `Thunder`: il primo attacco diretto, a segno o parato (`Hit.direct`: non la bruciatura; evento `enemyBlocked` per le parate, non la bolla del Sorcerer), lo scarica in un Bolt da 1 danno verso il nemico più vicino (i carichi fanno da magnete), a catena tra i nemici carichi (2 Bolt, 4 al livello 5); il bersaglio resta paralizzato per gli 0,8 s della saetta (passa dagli eventi `enemyDamage` di `Enemy.hurt` ed `enemyBlocked` di `resolveHit`; saetta in `fx/bolt.js`), `Burning`: dopo `BURN_T` esplode in un danno; se uccide, il corpo diventa carbone con `fx/char.js`, niente sangue; `Stunned`: stordito dal giavellotto della lancia) con durata, flag e effetti visivi;
    `infusion.js`: colpi del primario infusi dai favor, tutta la combo sbloccata dal livello 1 (`opt.src` nel `Hit`, evento `enemyHit` da `resolveHit`); il tiro si fa per colpo, anche parato da scudo o spada (evento `enemyStrike`; non la bolla del Sorcerer, `magicWard`); il livello dà la probabilità (`INFUSE_CHANCE`: 15/25/35%); dopo che lo stato scatta (esplosione, Bolt, blocco di ghiaccio sciolto per il tempo, non per morte) l'elemento non si riapplica a quel nemico per `INFUSE_CD` = 2,5 s (`status/infuseCd.js`) e ai livelli 3 e 5 l'intensità dello stato (bruciatura più rapida e poi esplosione sui vicini entro `BURN_SPLASH_R` = 3,5 m, con un anello di fuoco che si allarga fino al raggio, `fireNova` in `fx/fire.js`, Freeze più lento e poi, alla morte, Freeze o blocco passati ai vicini, raggio del Bolt e poi catene da 4); tre elementi, fuoco (`game.flameLv`), brina (`game.iceLv`) e tuono (`game.thunderLv`), con un tiro indipendente ciascuno; particelle (palette `fire`/`frost`/`spark`), scie, splash e Flame Storm stanno in `fx/fire.js`; ogni elemento ha la scia a gradiente di `fx/swingTrail.js` (shader, area a settore o a rettangolo) che percorre l'area del colpo nel verso del movimento (spada: fendente, rovescio, dall'alto verso il bordo nella chiusura; lancia: dal player alla punta nell'affondo e in ogni colpo della raffica; martello: dal centro al bordo nel colpo a terra e in ogni scossa): gelo bianco → azzurro → blu con brina, fuoco giallo chiaro → arancio → rosso con la coda a lingue tremolanti e fiamme che salgono dal fronte e restano un attimo a bruciare, tuono bianco → giallo che sfarfalla a scatti con una saetta a zigzag lungo la lama che corre col fronte, archi che crepitano nella scia e scintille; il gelo ha in più `fx/frost.js`: cristalli di ghiaccio che spuntano dal suolo e si frantumano (al passaggio della scia: bordo dell'area della spada, area e scosse del martello, lati e punta dell'affondo di lancia)
    `fx/infuseFx.js`: l'effetto sui colpi cresce col livello del favor in tre gradini (appena preso, livello 3, livello 5; `INFUSE_FX_STEP`):
    ogni gradino è una riga di moltiplicatori in `INFUSE_FX` (`data/tuning/elements.js`) per opacità, lunghezza e durata della scia, numero, dimensione
    e durata delle particelle, più quelli dell'elemento (fuoco: altezza delle fiamme; gelo: numero e dimensione dei cristalli, schegge;
    tuono: archi nella scia, spessore e sfarfallio delle saette). Il gradino centrale è l'effetto di riferimento (tutti 1)
  - `src/favors/` — `Favor` (livelli: `max`, `level`, `card()`; senza `max` è un evento singolo) e una classe per favor (`WrathFavor`, per ora fuori dal pool con `off` in attesa di rifarlo, `IceFavor` in `IceStormFavor.js`: Infuse Ice, 5 livelli (probabilità e intensità del Freeze), al massimo diventa Ice Storm, `ThunderFavor`: Infuse Thunder, 5 livelli, al massimo diventa Thunder Storm (fulmini gialli su tutta l'arena, tutti i nemici carichi), `FlameFavor`: Infuse Flame, 5 livelli (probabilità e intensità della bruciatura), al massimo diventa Flame Storm,
    `HeartFavor`: +1 cuore massimo per livello, al massimo diventa Full Heal; `ShieldFavor`: +1 scudo massimo per livello (`P.shieldMax`) e scudo pieno, al massimo diventa Full Shield; `SwordFavor`, `PommelFavor`, `SpearFavor`, `SweepFavor`, `HammerFavor`, `SpinFavor`; ogni scheda ha una riga di descrizione `desc`); `FavorManager` propone
    sempre tre schede: due che ciclano (a turno quelle proposte da più tempo) fra i potenziamenti dell'arma impugnata, principale e secondario finché non sono al massimo, e gli elementi (`element`: preso il secondo, il terzo non esce più), e una di supporto (`support`: Heart e Shield a turno); al massimo di tutto restano Storm, Storm, supporto;
    azzera i livelli a ogni partita e gestisce pausa e ripresa. Coin e cuori massimi valgono solo dentro la partita (si parte sempre con 3 cuori)
  - `src/render/retro.js` — effetto retrò in post dosato da 0 a 1 (fisso a `RETRO` = 0.3; lo slider "Retro" nell'HUD è nascosto con `hidden`):
    scena disegnata a risoluzione ridotta e ingrandita senza sfumare, meno colori per canale, retinatura Bayer 4×4
  - `src/render/bake.js` — "cottura" dei modelli costruiti a primitive, per ridurre le draw call (i modelli restano costruiti nel codice):
    `bakeNode` fonde i pezzi fermi (pilastro e pavimento, teschio, solchi del mercante) portando il colore del materiale nei vertici;
    `bakeModel` (in fondo a `makeHero`, `makeFoe`, `makeSlime`) fonde i pezzi diretti di ogni nodo animato, così le animazioni,
    lo smembramento (`userData.lower` resta separato) e i riferimenti (occhi, lama, cappello…) restano validi; i materiali del corpo
    (`mats`: lampo da colpo e tinte degli stati) diventano un materiale a colori dei vertici per modello, che prende il loro posto in `mats`.
    Con player e un nemico per tipo si passa da ~390 a ~100 draw call per fotogramma (il test "draw call" tiene il budget)
  - `src/fx/secondaryFlare.js` — la grammatica della mossa secondaria (tenuto premuto), uguale per ogni arma: luce viola che si carica
    nella mano finché la mossa parte (`Attack.releaseAt`), poi un lampo a stella all'impugnatura (giavellotto al lancio, colpo d'elsa allo scatto,
    giro del martello appena inizia); quando la secondaria parte la stessa stellina si accende anche sul tasto d'attacco (`Input.flareButton`)
    e la si trova sulla fascia delle schede dei favor dei secondari (`ui/icons.js`: `flareSvg`). Il tocco non ce l'ha mai: si capisce subito quale mossa è partita.
  - `src/fx/glow.js` — la luce dei lampi (`strikeLight`) e il materiale additivo (`add`); `src/fx/sparks.js` — scintille (`emitSparks`)
  - `src/fx/instanced.js` — particelle istanziate: fiamme, gelo, schegge, saette (Bolt e scosse del tuono), scintille, sangue e detriti
    non sono più una mesh (e una draw call) ciascuno. Il codice degli effetti resta com'era: ogni particella è un "fantasma"
    (`ghost(pool, forma, misure, material)`: un Object3D fuori scena con posizione, rotazione, scala, visibilità e un `material {color, opacity}`)
    e prima di ogni render `syncInstanced` (in `renderFrame`) lo copia in blocchi di istanze con colore e opacità propri.
    Pool: `fxPool` (fiamme, gelo, schegge, Bolt), `arcPool` (scosse, renderOrder 4), `addPool` (additive), `solidPool` (sangue, detriti).
    I pool trasparenti si ordinano con gli altri oggetti trasparenti come three.js ordinava le mesh singole: un blocco si chiude solo
    quando in mezzo c'è qualcosa che si sovrappone sullo schermo, così il risultato è lo stesso di prima (il test "effetti istanziati" lo verifica).
    Anche i tre cristalli di ogni grappolo di ghiaccio (`fx/frost.js`) sono fusi in una mesh. Con tutti gli elementi al massimo e 7 nemici
    si passa da ~750 a ~340 draw call per fotogramma
  - Segni a terra dei colpi, la regola: chi **ferisce** lascia un fendente sfumato verso l'interno, col bordo chiaro e netto sul limite
    esatto del danno: così si vede fin dove si colpisce e quanto lo allargano i favor
    (`src/fx/edgeTrail.js`, `makeEdge`: arco per fendente, rovescio e spazzata, rettangolo con la punta arrotondata per chiusura e affondo, ventaglio col bordo in punta per la raffica,
    cerchio già intero all'impatto per colpo a terra e scosse); il **viola pieno** è una **spinta senza danno**
    (arco del colpo d'elsa al livello 3, onda d'urto, giro del martello). Vale per tutte le armi; con la Furia il segno dei colpi è rosso
  - Scia della lama (`src/fx/bladeTrail.js`): nastro che segue la punta nelle mosse per cui l'arma lo chiede (`Weapon.trailTip`:
    spada, colpi della combo; lancia, la spazzata; martello, abbattuta del colpo a terra e giro, senza scintille), dal bianco al viola (rosso con la furia),
    vita `TRAIL_LIFE`, campioni raccordati con Catmull-Rom; scintille lilla (tavolozza `glint`) dalla punta quando corre.
    Polvere (`src/fx/dust.js`): sbuffi velati (tavolozza `dust`, opacità `DUST_A`) e sassolini; la chiusura li alza lungo i bordi
    dell'affondo, a ventaglio in punta e dietro ai piedi (`thrustDust`).
    Lancia (`src/fx/spearFx.js`): su affondo e raffica linee di velocità lungo l'asta mentre la punta scatta e, a lancia distesa
    (`spearStrike`), un'onda d'aria a mezzaluna davanti alla punta con scintille; la spazzata alza polvere lungo l'arco (`arcDust`).
    Martello: il colpo a terra (e ogni scossa) fa esplodere una corona di polvere, sbuffi lungo il bordo dell'area e sassi
    (`slamDust`); nel giro la testa alza polvere dal pavimento nel verso del giro (`src/fx/hammerFx.js`).
  - Camminata del player: a ogni appoggio uno sbuffo di polvere dietro il piede (`Player.animateWalk` → `stepDust`); la gamba che torna
    avanti piega il ginocchio (snodo `shinL`/`shinR` del modello, `WALK_KNEE*` in `tuning/player.js`), quella d'appoggio resta quasi tesa.
    In guardia (`src/entities/guard.js`, `STANCE.knee`) le ginocchia si piegano (~35°) e il bacino scende quanto serve al piede più basso.
    Nel colpo a terra del martello (`STOMP_KNEE_*` in `src/weapons/Hammer.js`) le ginocchia vanno in affondo: il piede avanti resta a terra, quello dietro sulle punte.
    Nella presa dell'arma a inizio partita (`KNEE_*` in `src/progression/Arming.js`) le ginocchia cedono all'impatto sotto il peso dell'arma, con i piedi piantati.
  - Guardia del player (`src/entities/guard.js`): a riposo e camminando una posa pronta all'attacco invece che eretta. Due strati
    sopra la posa di ogni fotogramma: `STANCE`, comune a tutte le armi (gambe aperte e sfalsate, bacino abbassato perché i piedi restino
    a terra, busto avanti e ruotato, testa che compensa; camminando si allenta di `GUARD_WALK_LOOSEN`), e l'impugnatura dell'arma
    (`Weapon.grip`: la spada ha `SWORD_GRIP`, lancia e martello la presa di sempre). Il peso `P.guard` esce in `GUARD_OUT_T` quando parte
    una mossa e rientra in `GUARD_IN_T` a fine mossa; niente guardia senz'arma, in bilico, nella scena di presa, da morto o in caduta.
  - Corsa del player (`src/entities/run.js`): la velocità decide l'animazione. Fino a `RUN_FROM` (60%) della velocità massima è la
    camminata, tra `RUN_FROM` e `RUN_TO` (90%) sfuma nella corsa (`P.run` da 0 a 1), poi è corsa piena: cosce ampie, ginocchio che si
    chiude nel ritorno, busto inclinato, un attimo di volo, braccia che pompano coi gomiti piegati. Velocità, accelerazione e comandi
    non cambiano (con la tastiera si attraversa la camminata in mezzo secondo). Stesso ritmo dei passi della camminata, bacino
    ricalcolato sulle gambe miste. In corsa la guardia si scioglie e l'impugnatura passa a `Weapon.runGrip`; ogni arma ha il suo
    porto (`idlePose`): spada col polso che tiene la lama inclinata in avanti e un po' in fuori (`SWORD_RUN_TILT`, `SWORD_RUN_GRIP`),
    lancia lungo il fianco, inclinata, col braccio quasi disteso (`SPEAR_RUN`), martello in spalla con la presa scivolata verso la testa
    e la sinistra libera (`HAM_RUN`). Le mosse partono a gomiti tesi dalla posa di sempre.
  - Morte del player con le giunture (`src/entities/death.js`, intensità `DEATH_S`): in volo ginocchia e gomiti scalciano scomposti,
    all'impatto cedono e rimbalzano, a terra resta il ginocchio sinistro alzato col piede sul pavimento (poi si affloscia di lato) e le
    braccia ruotano sulla spalla perché i gomiti si pieghino sul piano del pavimento. Tagliato all'anca, le gambe rimaste
    (`launchTop(...).crumple`) cedono in ginocchio coi piedi a terra e poi si accasciano all'indietro, appoggiate al pavimento.
    Da steso la testa scivola in su quanto basta perché la nuca poggi sul pavimento invece di entrarci (`headOnFloor`).
  - Sangue della morte del player (`src/fx/deathBlood.js`): all'impatto una chiazza a lobi e schizzi a goccia (più lunghi e numerosi
    nel verso della spinta), una strisciata lungo la scivolata e, dove il corpo si ferma, una pozza che si allarga in tempo reale
    con rivoli; tagliato all'anca, una pozza anche sotto le gambe rimaste. Resta a terra fino alla nuova partita.
  - Assorbimento (`src/progression/skull-charge.js`): dalla macchia a terra una scia viola corre lungo anelli e raggi fino al teschio;
    dalla sua testa esce polvere magica viola (`pathSparks`, istanziate: quasi tutte a fusione normale, qualche bagliore additivo), emessa lungo
    il tratto percorso in ogni fotogramma, che la segue, resta indietro salendo e svanisce.
  - Arena (`src/render/world.js`): pilastro di tamburi di pietra; il piano è un lastricato di pietre irregolari (`src/render/flagstones.js`:
    celle di Voronoi su una griglia sfalsata, seme fisso, alcune più scure e alcune più chiare, il piano dell'arena visibile nelle fughe),
    sopra anelli concentrici e raggi più scuri. Tutti i colori di pietra passano da `gc` (desaturati, `GROUND_SAT`). Tutto fuso in poche mesh (`render/bake.js`).
  - Nuvole (`src/render/world.js`): la coltre sono ~4600 cumuli in tre sotto-strati (tre InstancedMesh, icosaedro indicizzato: 42 vertici
    invece di 240). Prima di ogni render `cullClouds` mette in coda solo i cumuli dentro l'inquadratura, nello stesso ordine
    (se l'elenco non cambia non ricarica nulla): in partita da ~370k a ~50k triangoli per fotogramma, nell'intro da ~370k a ~120k
  - `src/progression/` — `Arming` (inizio partita: scelta dell'arma e cinematica di presa), `WaveDirector` (ritmo delle ondate: un'ondata può avere molti nemici, ma in campo
    ce ne sono al massimo `max` insieme; quando ne muore uno, dopo `reinforce` arriva un rinforzo col suo fulmine, sempre nella stessa ondata;
    le ondate fisse crescono da 5 a 8 nemici, quelle casuali partono da 9 e ne aggiungono uno a ogni ondata fino a 16, con più nemici in campo ogni 3 ondate), carica del teschio
    e level up, coin e oggetti a terra. `Merchant` (cartella `src/progression/merchant/`: `Merchant.js` la visita a stati e le regole del negozio, `stand.js` pilastri e sezioni
    sul teschio, `spirit.js` spirito e campana, `ui.js` prezzi, scheda, fumetto e pulsante; un oggetto nuovo in vendita è una riga di `src/data/shop.js`): lo si chiama con la sua scheda tra i favor (slot di supporto, a turno con Heart e Shield, solo se le monete bastano
    per la cosa più economica); scelta la scheda il mondo entra nel presagio (`src/fx/omen.js`: nuvole e nebbia viola, lampi viola tra le nuvole;
    `src/fx/runes.js`: rune incise sull'anello esterno dell'arena che pulsano lente di viola durante la chiamata, restano accese fisse
    col mercante in arena e si spengono quando se ne va)
    e lui arriva alla fine dell'ondata in corso al posto della pausa (subito, se l'ondata è già finita); il presagio svanisce con la campana;
    quattro pilastri (nord, sud, est, ovest, a `PED_DIST` dal centro), cerchi incisi a terra in partita, salgono a scatti con una Health Potion (ripristina un cuore, subito), uno Shield Oil (ripara una tacca dello scudo; solo se all'arrivo il player
    ha uno scudo addosso, altrimenti al suo posto un'altra pozione) e due pozioni a cariche diverse in vendita (`stock()`)
    (prezzi in `src/data/shop.js`, +`MERCHANT_PRICE_STEP` a ogni visita). Due sezioni a scorrimento coprono il teschio (carico ma spento): il cerchio del teschio
    è un pozzetto appena incassato (parete interna in ombra, `PIT_R` in `render/skull.js`) e le sezioni escono da sotto la parete come porte
    scorrevoli nello spessore del pavimento, ritagliate dallo shader al cerchio (si vedono solo dentro); la camera si allarga
    (`MERCHANT_ZOOM`) e stringe entro `PED_NEAR` da un pilastro, dove si apre la scheda e il pulsante d'attacco compra tenendolo `BUY_T`.
    La carica si vede anche nel mondo (col dito sul pulsante l'anello della UI si perde): un anello sospeso intorno alla cima del pilastro
    si riempie dall'alto in senso orario come quello del pulsante, l'oggetto si solleva e gira più svelto; a carica piena l'anello lampeggia
    e si allarga. Tenuto su un oggetto che non si può comprare, l'anello pulsa di rosso (`chargeFx`).
    Lo spirito compare sul cerchio interno inciso a terra (`MERCHANT_R`), in uno dei quattro punti diagonali: il più lontano dal player.
    Il mercante è uno spirito viola etereo nello stile faccettato dei personaggi: viandante incappucciato col volto nel buio e due occhi chiari,
    mantellina, fusciacca dorata, borse e una moneta d'oro al collo, maniche a campana e mani grandi spettrali (la veste sfuma in basso
    a brandelli e si scioglie in particelle, un'aura viola gli gira intorno) che fluttua accanto alla campana (compaiono insieme): un palo da tempietto su base di pietra, con fasce di ferro e un nastro viola, una campana vera
    a otto facce col batacchio e in cima una gemma viola che pulsa per farsi notare; è grande `BELL_SCALE` (×1.2) e sta a `BELL_OFF` dallo spirito; un fumetto dice frasi brevi a battute (`SAY`).
    Colpito, lo spirito si fa attraversare e indica la campana; un colpo alla campana lo congeda: pilastri giù, centro riaperto, si riparte con l'ondata successiva.
    Dopo `BELL_GLOW_T` la campana brilla piano. Col mercante la camera stringe e si allarga lenta (`MERCHANT_CAM_K`)
    `Potions` (`src/data/potions.js`, costanti in `tuning/merchant.js`): pozioni a cariche, non a tempo. Strength: i prossimi 20 attacchi a segno fanno danno doppio;
    Elemental (in vendita solo se si ha un elemento): i prossimi 20 attacchi a segno applicano gli elementi presi al 100%; ogni attacco consuma una carica
    sola, anche se colpisce più nemici (scosse del martello, colpi della raffica e giavellotto contano a parte). Magnet: per 3 ondate il raggio di raccolta
    è 6 volte più ampio e a fine ondata tutto il loot a terra vola al player. Le cariche si sommano; si azzerano a ogni partita.
    Nell'HUD una pillola per pozione sotto cuori e scudi (boccetta con l'icona, cariche, unità), che si accende alle ultime cariche.
- `src/audio/sfx.js` — effetti sonori sintetizzati in tempo reale con la Web Audio API, nessun file audio: `play('sword.slash1')`,
  `playSeq(...)` per una sequenza, `unlock()` al primo tocco. Ogni colpo varia un poco il tono (`vary`); un compressore evita la saturazione.
  Le ricette stanno in `src/data/sounds.js`, per categoria (strati di oscillatori o rumore, con tono che scorre, inviluppo, filtro, vibrato o arpeggio).
- `sfx.html` (+ `src/audio/library.js`) — la libreria dei suoni: schede per categoria con forma d'onda, id e dove suonano nel gioco,
  combo in sequenza, volume e variazione. Si apre da https://fbary.github.io/Ritual/sfx.html (anche `sfx.html#hammer` per una categoria).
  Revisione: su ogni scheda «Carica mp3» mette un sample al posto del suono sintetizzato (si ascolta e si vede la forma d'onda) e «Validato»
  approva la scheda così com'è (sample se caricato, altrimenti il sintetizzato); un sample nuovo toglie la spunta. Spunte e sample restano
  nel browser (IndexedDB `ritual-sfx-review`). «Esporta validati» scarica uno .zip (`src/audio/zip.js`, senza compressione) con
  `manifest.json` (`{id, source: 'synth' | 'sample', file}` delle sole schede validate) e `samples/<id>.mp3`: è il pacchetto dell'import nel gioco,
  che considera solo le schede validate.
- `tests/` — test di regressione automatici: `node tests/run.js` (tre alla volta; `JOBS=1` per uno solo), oppure `node tests/run.js favor` per filtrare per nome,
  `node tests/run.js weapons/` per argomento. I test sono in `tests/suites/`, un file per argomento; `tests/lib.js` ha gli attrezzi comuni
- `manifest.webmanifest`, `sw.js`, `icons/` — web app installabile, a schermo intero e giocabile offline

## Provarlo in locale

```
python3 -m http.server 8000
```
e apri http://localhost:8000 (aprire il file con doppio clic non basta: serve un server locale).
Aggiungendo `?test` all'indirizzo si attiva l'accesso di debug usato dai test (`window.__T`).

## Pubblicazione

GitHub Pages dal branch `main`, cartella root.
Sito: https://fbary.github.io/Ritual/

Ogni push su `main` aggiorna il sito;
il service worker carica sempre la pagina dalla rete, quindi l'app installata riceve la nuova versione al riavvio.
