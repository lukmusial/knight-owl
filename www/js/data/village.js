/**
 * The characters of Santa's village: who they are, where they stand and what
 * they ask Mr Owl for. They are not in MONSTERS, so no other level draws them.
 *
 * kind        sprite sheet (assets/proto/iso/villagers/, assets/proto/card/)
 * place       landmark or house of XmasModel they stand by
 * stands      'fort' or 'astray' for the two who are not simply beside their place (XmasQuest)
 * fight       a snowball fight instead of a challenge (XmasBattles)
 * scene       painted room of the encounter card (MonsterStage)
 * difficulty  1-3, as a monster's
 * reward      'present' or 'husky'
 * requests    two each; the seed picks the one they have this time:
 *             ask, and thanks once helped, both bilingual
 */

const VILLAGERS = [
  {
    id: 'rysio', kind: 'reindeer', place: 'start', scene: 'village_square', difficulty: 1, reward: 'present',
    name: 'Rysio the Reindeer', namePL: 'Renifer Rysio',
    requests: [
      { ask: 'Trixie painted over the signpost! Help me read it, or I will never find the stable.',
        askPL: 'Trixie zamalowała drogowskaz! Pomóż mi go odczytać, bo nigdy nie trafię do stajni.',
        thanks: 'Left at the big spruce, of course! I found this present in the snow. It is yours.',
        thanksPL: 'W lewo przy dużym świerku, no jasne! Ten prezent znalazłem w śniegu. Jest twój.' },
      { ask: 'The elves took my bell. They will give it back if I solve a riddle in Polish.',
        askPL: 'Elfy zabrały mi dzwonek. Oddadzą go, jeśli rozwiążę zagadkę po polsku.',
        thanks: 'Listen, it rings again! The elves left this present too.',
        thanksPL: 'Posłuchaj, znowu dzwoni! Elfy zostawiły też ten prezent.' }
    ]
  },
  {
    id: 'pola', kind: 'penguin', place: 'square', scene: 'village_square', difficulty: 1, reward: 'present', wanders: true,
    name: 'Pola the Penguin', namePL: 'Pingwinka Pola',
    requests: [
      { ask: 'I want a photo with the Christmas tree, but I do not know how to ask for one in Polish. Will you help me?',
        askPL: 'Chcę mieć zdjęcie z choinką, ale nie wiem, jak o nie poprosić po polsku. Pomożesz mi?',
        thanks: 'Click! A perfect photo. This present was lying behind the tree, take it.',
        thanksPL: 'Pstryk! Idealne zdjęcie. Ten prezent leżał za choinką, weź go.' },
      { ask: 'I have a hundred photos and not one caption. Will you help me write them?',
        askPL: 'Mam sto zdjęć i ani jednego podpisu. Pomożesz mi je podpisać?',
        thanks: 'Now everyone at home will understand them. An elf dropped this present, take it.',
        thanksPL: 'Teraz w domu wszyscy je zrozumieją. Jakiś elf upuścił ten prezent, weź go.' }
    ]
  },
  {
    id: 'bartek', kind: 'polar_bear', place: 'bakery', scene: 'village_square', difficulty: 1, reward: 'present',
    name: 'Bartek the Polar Bear', namePL: 'Niedźwiedź Bartek',
    requests: [
      { ask: 'It smells of gingerbread here! Help me order some in Polish.',
        askPL: 'Ale tu pachnie piernikami! Pomóż mi zamówić kilka po polsku.',
        thanks: 'Mmm, delicious! There was a present in the gingerbread box.',
        thanksPL: 'Mniam, pyszne! W pudełku z piernikami był prezent.' },
      { ask: 'The recipe is in Polish, and I put in snow instead of flour. Help!',
        askPL: 'Przepis jest po polsku, a ja zamiast mąki wsypałem śnieg. Ratunku!',
        thanks: 'Flour, not snow. Now I know! This present is for you.',
        thanksPL: 'Mąka, nie śnieg. Teraz już wiem! Ten prezent jest dla ciebie.' }
    ]
  },
  {
    id: 'kajtek', kind: 'village_elf', place: 'toyshop', scene: 'village_workshop', difficulty: 1, reward: 'present',
    name: 'Kajtek the Elf', namePL: 'Elf Kajtek',
    requests: [
      { ask: 'Trixie\'s gang mixed up all the labels on the toys. I am a good elf, honest! Help me sort them out.',
        askPL: 'Banda Trixie pomieszała wszystkie etykiety na zabawkach. Ja jestem dobrym elfem, słowo! Pomóż mi je uporządkować.',
        thanks: 'Every toy has its own name again. Trixie hid this present on the top shelf.',
        thanksPL: 'Każda zabawka znowu ma swoją nazwę. Trixie schowała ten prezent na najwyższej półce.' },
      { ask: 'My talking teddy says nothing but nonsense. Help me mend its words.',
        askPL: 'Mój mówiący miś plecie same bzdury. Pomóż mi naprawić jego słowa.',
        thanks: 'It says "good morning" again! This present is your reward.',
        thanksPL: 'Znowu mówi „dzień dobry”! Ten prezent to twoja nagroda.' }
    ]
  },
  {
    id: 'pepe', kind: 'penguin', place: 'post', scene: 'village_square', difficulty: 2, reward: 'present', wanders: true,
    name: 'Pepe the Penguin', namePL: 'Pingwin Pepe',
    requests: [
      { ask: 'I want to send a postcard to Antarctica, but at the post office they read only Polish. Will you help me?',
        askPL: 'Chcę wysłać pocztówkę na Antarktydę, ale na poczcie czytają tylko po polsku. Pomożesz mi?',
        thanks: 'Posted! And look, there was a present in the letter box.',
        thanksPL: 'Wysłana! I zobacz, w skrzynce na listy był prezent.' },
      { ask: 'This letter to Santa got wet in the snow. Help me make out the words.',
        askPL: 'Ten list do Mikołaja zamókł na śniegu. Pomóż mi odczytać słowa.',
        thanks: 'Now Santa will understand it. Take him this present as well.',
        thanksPL: 'Teraz Mikołaj go zrozumie. Zanieś mu też ten prezent.' }
    ]
  },
  {
    id: 'pawel', kind: 'penguin', place: 'inn', scene: 'village_square', difficulty: 2, reward: 'present', wanders: true,
    name: 'Paweł the Penguin', namePL: 'Pingwin Paweł',
    requests: [
      { ask: 'The menu is in Polish. Last time I ordered a lamp by mistake. Help me!',
        askPL: 'Menu jest po polsku. Ostatnio przez pomyłkę zamówiłem lampę. Pomóż mi!',
        thanks: 'Hot soup at last! This present was lying under the table.',
        thanksPL: 'Nareszcie gorąca zupa! Ten prezent leżał pod stołem.' },
      { ask: 'I have lost the key to my room, and I cannot explain it in Polish.',
        askPL: 'Zgubiłem klucz do pokoju i nie umiem tego wytłumaczyć po polsku.',
        thanks: 'The key was in my hat! And the present beside it is for you.',
        thanksPL: 'Klucz był w mojej czapce! A prezent, który leżał obok, jest dla ciebie.' }
    ]
  },
  {
    id: 'stas', kind: 'village_elf', place: 'carpenter', scene: 'village_workshop', difficulty: 2, reward: 'present',
    name: 'Staś the Elf', namePL: 'Elf Staś',
    requests: [
      { ask: 'I am building a sledge, but the plans are in Polish, and I skipped those lessons.',
        askPL: 'Buduję sanki, ale plany są po polsku, a ja opuściłem te lekcje.',
        thanks: 'So that is where the runner goes! I found this present under the wood shavings.',
        thanksPL: 'A więc to tutaj idzie płoza! Ten prezent znalazłem pod wiórami.' },
      { ask: 'Somebody swapped my tools for candy canes. Help me write down what is missing.',
        askPL: 'Ktoś zamienił moje narzędzia na cukrowe laski. Pomóż mi spisać, czego brakuje.',
        thanks: 'The list is ready. The candy canes I am keeping! And this present is for you.',
        thanksPL: 'Lista gotowa. Cukrowe laski sobie zostawię! A ten prezent jest dla ciebie.' }
    ]
  },
  {
    id: 'ula', kind: 'penguin', place: 'pier', scene: 'village_lake', difficulty: 2, reward: 'present', wanders: true,
    name: 'Ula the Penguin', namePL: 'Pingwinka Ula',
    requests: [
      { ask: 'There is a husky out on the ice, pulling and pulling at something! But first help me read this sign.',
        askPL: 'Tam na lodzie jest husky i coś ciągnie, i ciągnie! Ale najpierw pomóż mi przeczytać tę tablicę.',
        thanks: 'The sign says the ice is thick. Skate carefully! And take this present.',
        thanksPL: 'Na tablicy jest napisane, że lód jest gruby. Jeźdź ostrożnie! I weź ten prezent.' },
      { ask: 'My skating teacher speaks only Polish, and I keep falling over. What is she telling me?',
        askPL: 'Moja trenerka mówi tylko po polsku, a ja ciągle się przewracam. Co ona do mnie mówi?',
        thanks: 'Bend your knees, of course! This present came sliding right up to my feet.',
        thanksPL: 'Ugnij kolana, no jasne! Ten prezent przyjechał po lodzie prosto pod moje nogi.' }
    ]
  },
  {
    id: 'bianka', kind: 'polar_bear', place: 'bears', scene: 'village_camp', difficulty: 2, reward: 'present',
    name: 'Bianka the Polar Bear', namePL: 'Niedźwiedzica Bianka',
    requests: [
      { ask: 'I am knitting a scarf with Polish words on it. Help me check them.',
        askPL: 'Robię na drutach szalik z polskimi słowami. Pomóż mi je sprawdzić.',
        thanks: 'What a beautiful scarf! And this present was lying under my wool.',
        thanksPL: 'Jaki piękny szalik! A ten prezent leżał pod moją wełną.' },
      { ask: 'The cubs want a bedtime story, but some words are missing from the book. Will you help me read it?',
        askPL: 'Maluchy chcą bajkę na dobranoc, ale w książce brakuje słów. Pomożesz mi ją przeczytać?',
        thanks: 'They are asleep at last. Shh! Take this present.',
        thanksPL: 'Nareszcie śpią. Ciii! Weź ten prezent.' }
    ]
  },
  {
    id: 'bruno', kind: 'polar_bear', place: 'bears', scene: 'village_camp', difficulty: 3, reward: 'husky',
    name: 'Bruno the Polar Bear', namePL: 'Niedźwiedź Bruno',
    requests: [
      { ask: 'A lost husky came to our fire. I will give it only to somebody clever. Show me your Polish!',
        askPL: 'Do naszego ogniska przyszedł zagubiony pies. Oddam go tylko komuś mądremu. Pokaż, co umiesz po polsku!',
        thanks: 'Clever owl! Take good care of the husky.',
        thanksPL: 'Mądra sowa! Opiekuj się dobrze tym psem.' },
      { ask: 'The husky and I are playing a word game, and I am stuck. Help me finish it.',
        askPL: 'Gram z tym psem w słowa i utknąłem. Pomóż mi skończyć.',
        thanks: 'We won! The husky likes you. Take it along.',
        thanksPL: 'Wygraliśmy! Pies cię polubił. Weź go ze sobą.' }
    ]
  },
  {
    id: 'renia', kind: 'reindeer', place: 'stable', scene: 'village_stable', difficulty: 3, reward: 'husky',
    name: 'Renia the Reindeer', namePL: 'Reniferka Renia',
    requests: [
      { ask: 'There is a husky asleep in my hay, and it understands only Polish. Help me talk to it.',
        askPL: 'W moim sianie śpi pies i rozumie tylko po polsku. Pomóż mi z nim porozmawiać.',
        thanks: 'Look, it is wagging its tail! It wants to go with you.',
        thanksPL: 'Patrz, merda ogonem! Chce iść z tobą.' },
      { ask: 'The elves hid a husky\'s harness and left nothing but a note in Polish. Help me read it.',
        askPL: 'Elfy schowały uprząż jednego z psów i zostawiły tylko kartkę po polsku. Pomóż mi ją przeczytać.',
        thanks: 'The harness was under the hay! Now this husky can pull your sleigh.',
        thanksPL: 'Uprząż była pod sianem! Teraz ten pies może ciągnąć twoje sanie.' }
    ]
  },
  {
    id: 'lost_husky', kind: 'husky', place: 'lost_husky', stands: 'astray', scene: 'village_camp', difficulty: 2, reward: 'husky',
    name: 'The Lost Husky', namePL: 'Zagubiony pies',
    requests: [
      { ask: 'The husky is cold and frightened. It comes only when it is called in good Polish. Will you try?',
        askPL: 'Pies zmarzł i się boi. Podejdzie tylko wtedy, gdy zawoła się go ładnie po polsku. Spróbujesz?',
        thanks: 'Woof! The husky licks your wing. It knows the way to the square now.',
        thanksPL: 'Hau! Pies liże cię po skrzydle. Teraz już zna drogę na plac.' },
      { ask: 'The husky has a note on its collar: "I follow whoever can answer this." Will you help it?',
        askPL: 'Pies ma na obroży karteczkę: „Idę za tym, kto zna odpowiedź”. Pomożesz mu?',
        thanks: 'Woof, woof! That was the right answer. The husky is not lost any more.',
        thanksPL: 'Hau, hau! To była dobra odpowiedź. Pies już się nie zgubi.' }
    ]
  },
  {
    id: 'gang', kind: 'village_elf', place: 'fort', stands: 'fort', fight: true, scene: 'village_square', difficulty: 3, reward: 'husky',
    name: 'Trixie\'s Elves', namePL: 'Elfy Trixie',
    requests: [
      { ask: 'Ha, an owl at our snow fort! Beat us, and we will give the husky back.',
        askPL: 'Ha, sowa pod naszą śnieżną twierdzą! Pokonaj nas, a oddamy psa.',
        thanks: 'All right, all right, you win! Take the husky. Trixie will be so cross with us...',
        thanksPL: 'No dobrze, dobrze, wygrywasz! Bierz psa. Ale Trixie będzie na nas zła...' },
      { ask: 'Halt! Nobody gets this husky without a fight. Are you ready, owl?',
        askPL: 'Stój! Bez walki nikt nie dostanie tego psa. Gotowa, sowo?',
        thanks: 'We give up! The husky is yours. It ate all our gingerbread anyway.',
        thanksPL: 'Poddajemy się! Pies jest twój. I tak zjadł nam wszystkie pierniki.' }
    ]
  }
];

/** The husky out on the ice: three pulls free the present it has got hold of */
const LAKE_HUSKY = {
  id: 'lake_husky', kind: 'husky', scene: 'village_lake', difficulty: 2, reward: 'husky',
  name: 'The Husky on the Ice', namePL: 'Pies na lodzie',
  ask: 'The husky has got hold of a present frozen into the ice, and it will not let go. Every right answer helps it pull!',
  askPL: 'Pies chwycił prezent, który wmarzł w lód, i nie chce puścić. Każda dobra odpowiedź pomaga mu ciągnąć!',
  thanks: 'Pop! The present is out, and the husky is yours. It runs off to the square, to the sleigh.',
  thanksPL: 'Plum! Prezent jest wolny, a pies jest twój. Biegnie na plac, do sań.'
};

/** What is said in the snowball fight at the fort */
const SNOW_FIGHT = {
  start: { en: 'Catch, owl!', pl: 'Łap, sowo!' },
  ouch: [
    { en: 'Brr! Right in the ear!', pl: 'Brr! Prosto w ucho!' },
    { en: 'Hey, that is cold!', pl: 'Hej, to zimne!' },
    { en: 'How did you do that?', pl: 'Jak to zrobiłeś?' },
    { en: 'My hat!', pl: 'Moja czapka!' },
    { en: 'Snow down my collar!', pl: 'Śnieg za kołnierzem!' }
  ],
  giveUp: { en: 'Stop, stop! We give up!', pl: 'Stop, stop! Poddajemy się!' },
  won: { en: 'You have won the snowball fight!', pl: 'Wygrywasz bitwę na śnieżki!' },
  lost: { en: 'You are all covered in snow! The elves win this time.', pl: 'Cały jesteś w śniegu! Tym razem wygrywają elfy.' },
  again: 'Shake off the snow, catch your breath, and try again!',
  againPL: 'Otrzep się ze śniegu, złap oddech i spróbuj jeszcze raz!'
};

/** Trixie on Santa's doorstep: a duel with candy canes. Each taunt has the answer Mr Owl gives it with a hit */
const DUEL = {
  id: 'trixie', scene: 'village_steps', name: 'Trixie', namePL: 'Trixie',
  ask: 'Stop right there! Nobody sees Santa before they have beaten me. Choose your candy cane, owl!',
  askPL: 'Ani kroku dalej! Nikt nie wejdzie do Mikołaja, zanim mnie nie pokona. Wybieraj cukrową laskę, sowo!',
  taunts: [
    { en: 'My candy cane has sent bigger birds than you flying south!', pl: 'Moja cukrowa laska przegoniła na południe większe ptaki niż ty!',
      reply: 'Owls do not fly south. We stay, and we win.', replyPL: 'Sowy nie odlatują na południe. Zostajemy i wygrywamy.' },
    { en: 'You fence like a snowman with a broken broom!', pl: 'Walczysz jak bałwan ze złamaną miotłą!',
      reply: 'At least I do not melt when it gets hot.', replyPL: 'Za to nie topnieję, gdy robi się gorąco.' },
    { en: 'I hid fifteen presents, and it took you all day!', pl: 'Schowałam piętnaście prezentów, a ty szukałeś cały dzień!',
      reply: 'And I found them with one eye shut.', replyPL: 'I znalazłem je z jednym okiem zamkniętym.' },
    { en: 'Go home and count your feathers!', pl: 'Wracaj do domu liczyć piórka!',
      reply: 'I have more of them than you have excuses.', replyPL: 'Mam ich więcej niż ty wymówek.' },
    { en: 'Nobody gets past me. Not even Santa!', pl: 'Nikt koło mnie nie przejdzie. Nawet Mikołaj!',
      reply: 'Then move over. It is cold out here.', replyPL: 'To się przesuń. Zimno tu.' },
    { en: 'Your hat is bigger than your brain!', pl: 'Twoja czapka jest większa niż twój mózg!',
      reply: 'It has a lot of ideas to keep warm.', replyPL: 'Musi ogrzać mnóstwo pomysłów.' }
  ],
  back: { en: 'Ha! Back to the start!', pl: 'Ha! Wracasz na początek!' },
  beaten: { en: 'All right, you win... I only wanted somebody to play with.', pl: 'No dobrze, wygrywasz... Chciałam tylko, żeby ktoś się ze mną pobawił.' },
  won: { en: 'Three hits! The way to Santa is free.', pl: 'Trzy trafienia! Droga do Mikołaja jest wolna.' }
};

/** Santa, at the end of it all */
const SANTA = {
  id: 'santa', scene: 'village_santa', name: 'Santa', namePL: 'Święty Mikołaj',
  ask: 'Mr Owl! Every present is here, and the huskies are home. You have saved Christmas! And Trixie? There is a present for her too. Nobody should be left out today.',
  askPL: 'Panie Sowo! Wszystkie prezenty są na miejscu, a psy wróciły do domu. Uratowałeś święta! A Trixie? Dla niej też jest prezent. Dziś nikt nie powinien zostać sam.',
  bye: { en: 'Merry Christmas!', pl: 'Wesołych Świąt!' }
};

/** Santa's letter, read once when the game begins */
const SANTA_LETTER = {
  title: 'A letter from Santa', titlePL: 'List od Świętego Mikołaja',
  lines: [
    { en: 'Dear Mr Owl,', pl: 'Drogi Panie Sowo,' },
    { en: 'Trixie and her elves have hidden the presents all over the village, and my huskies have run away!',
      pl: 'Trixie i jej elfy schowały prezenty w całej wiosce, a moje psy uciekły!' },
    { en: 'Please find {presents} presents and {huskies} of my {team} huskies. Help the others in the village: they know a lot.',
      pl: 'Znajdź, proszę, {presents} prezentów i {huskies} z moich {team} psów. Pomagaj innym w wiosce: dużo wiedzą.' },
    { en: 'I have locked my door against snowballs. I will open it when you have found them.',
      pl: 'Zamknąłem drzwi przed śnieżkami. Otworzę, gdy je znajdziesz.' }
  ],
  sign: 'Santa', signPL: 'Święty Mikołaj'
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { VILLAGERS, LAKE_HUSKY, SNOW_FIGHT, DUEL, SANTA, SANTA_LETTER };
}
