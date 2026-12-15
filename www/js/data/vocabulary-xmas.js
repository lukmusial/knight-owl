/**
 * Christmas words, asked only in Santa's village (ProtoXmas adds them to the
 * question pool). Each entry of XMAS_WORDS makes two questions: what the
 * Polish word means, and which Polish word is the English one.
 * [polish, english, difficulty, three wrong English answers, three wrong Polish answers, example, its translation]
 * Both questions of a word share a `pair`, so they are not asked one right after the other (Questions).
 */

const XMAS_WORDS = [
  ['choinka', 'Christmas tree', 1, ['candle', 'forest', 'star'], ['świeczka', 'gwiazda', 'las'], 'Choinka stoi na placu.', 'The Christmas tree stands in the square.'],
  ['prezent', 'present', 1, ['ribbon', 'letter', 'toy'], ['list', 'wstążka', 'zabawka'], 'To jest prezent dla ciebie.', 'This is a present for you.'],
  ['śnieg', 'snow', 1, ['ice', 'rain', 'wind'], ['lód', 'deszcz', 'wiatr'], 'Pada śnieg.', 'It is snowing.'],
  ['bałwan', 'snowman', 1, ['snowball', 'sledge', 'penguin'], ['śnieżka', 'sanki', 'pingwin'], 'Bałwan ma nos z marchewki.', 'The snowman has a carrot nose.'],
  ['renifer', 'reindeer', 1, ['horse', 'polar bear', 'moose'], ['koń', 'łoś', 'sarna'], 'Renifer mieszka w stajni.', 'The reindeer lives in the stable.'],
  ['pingwin', 'penguin', 1, ['owl', 'duck', 'seal'], ['sowa', 'kaczka', 'foka'], 'Pingwin robi zdjęcie.', 'The penguin is taking a photo.'],
  ['gwiazda', 'star', 1, ['moon', 'sun', 'cloud'], ['księżyc', 'słońce', 'chmura'], 'Gwiazda świeci na choince.', 'The star shines on the Christmas tree.'],
  ['lód', 'ice', 1, ['snow', 'water', 'glass'], ['śnieg', 'woda', 'szkło'], 'Lód na jeziorze jest gruby.', 'The ice on the lake is thick.'],
  ['zima', 'winter', 1, ['summer', 'spring', 'autumn'], ['lato', 'wiosna', 'jesień'], 'Zima jest biała.', 'Winter is white.'],
  ['czapka', 'hat', 1, ['scarf', 'coat', 'shoe'], ['szalik', 'płaszcz', 'but'], 'Pan Sowa ma czerwoną czapkę.', 'Mr Owl has a red hat.'],
  ['szalik', 'scarf', 1, ['hat', 'glove', 'belt'], ['czapka', 'rękawiczka', 'pasek'], 'Niedźwiedź nosi szalik.', 'The bear is wearing a scarf.'],
  ['dzwonek', 'bell', 1, ['drum', 'candle', 'star'], ['bęben', 'świeczka', 'klucz'], 'Dzwonek dzwoni przy saniach.', 'A bell rings on the sleigh.'],
  ['pudełko', 'box', 1, ['bag', 'basket', 'bowl'], ['torba', 'koszyk', 'miska'], 'W pudełku jest prezent.', 'There is a present in the box.'],
  ['sanki', 'sledge', 1, ['ice skates', 'bicycle', 'boat'], ['łyżwy', 'rower', 'łódka'], 'Zjeżdżamy na sankach.', 'We are going down on a sledge.'],
  ['Święty Mikołaj', 'Santa Claus', 1, ['snowman', 'king', 'baker'], ['bałwan', 'król', 'piekarz'], 'Święty Mikołaj czeka na prezenty.', 'Santa Claus is waiting for the presents.'],

  ['sanie', 'sleigh', 2, ['train', 'ice skates', 'fence'], ['łyżwy', 'pociąg', 'płot'], 'Psy ciągną sanie.', 'The dogs are pulling the sleigh.'],
  ['śnieżka', 'snowball', 2, ['snowman', 'snowflake', 'bauble'], ['bałwan', 'płatek śniegu', 'bombka'], 'Elf rzuca śnieżką.', 'The elf throws a snowball.'],
  ['łyżwy', 'ice skates', 2, ['skis', 'boots', 'gloves'], ['narty', 'buty', 'rękawiczki'], 'Zakładam łyżwy.', 'I am putting on my ice skates.'],
  ['rękawiczki', 'gloves', 2, ['socks', 'shoes', 'trousers'], ['skarpety', 'buty', 'spodnie'], 'Gdzie są moje rękawiczki?', 'Where are my gloves?'],
  ['skarpeta', 'sock', 2, ['shirt', 'glove', 'sack'], ['koszula', 'rękawiczka', 'worek'], 'Skarpeta wisi przy kominku.', 'A sock is hanging by the fireplace.'],
  ['pierniki', 'gingerbread biscuits', 2, ['dumplings', 'apples', 'sweets'], ['pierogi', 'jabłka', 'cukierki'], 'Pierniki pachną cynamonem.', 'The gingerbread smells of cinnamon.'],
  ['świeczka', 'candle', 2, ['lamp', 'match', 'chimney'], ['lampa', 'zapałka', 'komin'], 'Świeczka stoi na oknie.', 'The candle stands in the window.'],
  ['bombka', 'bauble', 2, ['balloon', 'bell', 'apple'], ['balon', 'dzwonek', 'jabłko'], 'Bombka spadła z choinki.', 'A bauble fell off the Christmas tree.'],
  ['anioł', 'angel', 2, ['elf', 'ghost', 'star'], ['elf', 'duch', 'gwiazda'], 'Anioł ma białe skrzydła.', 'The angel has white wings.'],
  ['kominek', 'fireplace', 2, ['chimney', 'oven', 'window'], ['komin', 'piec', 'okno'], 'Siedzimy przy kominku.', 'We are sitting by the fireplace.'],
  ['komin', 'chimney', 2, ['roof', 'fireplace', 'ladder'], ['dach', 'kominek', 'drabina'], 'Dym leci z komina.', 'Smoke is coming out of the chimney.'],
  ['mróz', 'frost', 2, ['fog', 'heat', 'storm'], ['mgła', 'upał', 'burza'], 'Mróz maluje na szybach.', 'Frost paints on the window panes.'],
  ['wstążka', 'ribbon', 2, ['rope', 'paper', 'box'], ['lina', 'papier', 'pudełko'], 'Prezent ma złotą wstążkę.', 'The present has a golden ribbon.'],
  ['worek', 'sack', 2, ['basket', 'pocket', 'suitcase'], ['koszyk', 'kieszeń', 'walizka'], 'Mikołaj niesie worek.', 'Santa is carrying a sack.'],
  ['niedźwiedź polarny', 'polar bear', 2, ['brown bear', 'husky', 'seal'], ['niedźwiedź brunatny', 'husky', 'foka'], 'Niedźwiedź polarny jest biały.', 'The polar bear is white.'],

  ['kolęda', 'Christmas carol', 3, ['Christmas card', 'bedtime story', 'recipe'], ['pocztówka', 'bajka', 'przepis'], 'Śpiewamy kolędę.', 'We are singing a Christmas carol.'],
  ['Wigilia', 'Christmas Eve', 3, ['Easter', 'New Year\'s Eve', 'birthday'], ['Wielkanoc', 'sylwester', 'urodziny'], 'Wigilia jest 24 grudnia.', 'Christmas Eve is on the 24th of December.'],
  ['płatek śniegu', 'snowflake', 3, ['snowball', 'icicle', 'feather'], ['śnieżka', 'sopel', 'piórko'], 'Płatek śniegu topi się na dłoni.', 'A snowflake melts on your hand.'],
  ['sopel', 'icicle', 3, ['snowflake', 'candle', 'needle'], ['płatek śniegu', 'świeczka', 'igła'], 'Sopel wisi z dachu.', 'An icicle hangs from the roof.'],
  ['barszcz', 'beetroot soup', 3, ['mushroom sauce', 'fruit tea', 'cabbage'], ['rosół', 'kapusta', 'herbata'], 'W Wigilię jemy barszcz.', 'On Christmas Eve we eat beetroot soup.'],
  ['opłatek', 'Christmas wafer', 3, ['pancake', 'biscuit', 'bread roll'], ['naleśnik', 'ciastko', 'bułka'], 'Dzielimy się opłatkiem.', 'We share the Christmas wafer.'],
  ['życzenia', 'wishes', 3, ['questions', 'promises', 'gifts'], ['pytania', 'obietnice', 'prezenty'], 'Składamy sobie życzenia.', 'We give each other our good wishes.'],
  ['łańcuch', 'chain', 3, ['tablecloth', 'shoelace', 'curtain'], ['obrus', 'sznurówka', 'zasłona'], 'Łańcuch wisi na choince.', 'A chain hangs on the Christmas tree.'],
  ['uprząż', 'harness', 3, ['collar', 'saddle', 'whip'], ['obroża', 'siodło', 'smycz'], 'Pies ma czerwoną uprząż.', 'The dog has a red harness.'],
  ['zaprzęg', 'dog team', 3, ['stable', 'race', 'forest path'], ['stajnia', 'wyścig', 'ścieżka'], 'Zaprzęg ma pięć psów.', 'The team has five dogs.'],

  // added later: kept at the end, so the ids of the words above (in saves and the profile) stay what they were
  ['zabawka', 'toy', 1, ['book', 'ball', 'cup'], ['książka', 'piłka', 'kubek'], 'Elf robi zabawkę.', 'The elf is making a toy.'],
  ['ciasto', 'cake', 1, ['bread', 'soup', 'cheese'], ['chleb', 'zupa', 'ser'], 'Babcia piecze ciasto.', 'Grandma is baking a cake.'],
  ['herbata', 'tea', 1, ['milk', 'juice', 'coffee'], ['mleko', 'sok', 'kawa'], 'Pijemy gorącą herbatę.', 'We are drinking hot tea.'],
  ['dom', 'house', 1, ['tree', 'road', 'shop'], ['drzewo', 'droga', 'sklep'], 'Dom ma czerwone drzwi.', 'The house has a red door.'],
  ['drzewo', 'tree', 1, ['flower', 'house', 'stone'], ['kwiat', 'dom', 'kamień'], 'Na drzewie siedzi ptak.', 'A bird is sitting in the tree.'],
  ['zimno', 'cold', 1, ['hot', 'wet', 'dark'], ['ciepło', 'mokro', 'ciemno'], 'Na dworze jest zimno.', 'It is cold outside.'],
  ['noc', 'night', 1, ['day', 'evening', 'morning'], ['dzień', 'wieczór', 'rano'], 'Noc jest długa i ciemna.', 'The night is long and dark.'],
  ['pies', 'dog', 1, ['cat', 'fox', 'horse'], ['kot', 'lis', 'koń'], 'Pies ciągnie sanie.', 'The dog is pulling the sleigh.'],
  ['lis', 'fox', 1, ['wolf', 'hare', 'dog'], ['wilk', 'zając', 'pies'], 'Lis biegnie przez las.', 'The fox runs through the forest.'],
  ['las', 'forest', 1, ['field', 'lake', 'garden'], ['pole', 'jezioro', 'ogród'], 'W lesie jest dużo śniegu.', 'There is a lot of snow in the forest.'],
  ['jezioro', 'lake', 1, ['river', 'sea', 'mountain'], ['rzeka', 'morze', 'góra'], 'Jezioro jest zamarznięte.', 'The lake is frozen.'],
  ['buty', 'shoes', 1, ['socks', 'gloves', 'trousers'], ['skarpety', 'rękawiczki', 'spodnie'], 'Mam ciepłe buty.', 'I have warm shoes.'],
  ['kurtka', 'jacket', 1, ['shirt', 'dress', 'hat'], ['koszula', 'sukienka', 'czapka'], 'Załóż kurtkę!', 'Put on your jacket!'],
  ['sowa', 'owl', 1, ['duck', 'crow', 'robin'], ['kaczka', 'wrona', 'rudzik'], 'Sowa ma czerwoną czapkę.', 'The owl has a red hat.'],
  ['ptak', 'bird', 1, ['fish', 'mouse', 'bee'], ['ryba', 'mysz', 'pszczoła'], 'Ptak siedzi na choince.', 'A bird is sitting on the Christmas tree.'],

  ['narty', 'skis', 2, ['ice skates', 'sledge', 'ski poles'], ['łyżwy', 'sanki', 'kijki'], 'Jadę na nartach.', 'I am skiing.'],
  ['wiewiórka', 'squirrel', 2, ['hedgehog', 'mouse', 'hare'], ['jeż', 'mysz', 'zając'], 'Wiewiórka chowa się pod świerkiem.', 'The squirrel hides under the spruce.'],
  ['świerk', 'spruce', 2, ['pine', 'oak', 'birch'], ['sosna', 'dąb', 'brzoza'], 'Świerk jest pokryty śniegiem.', 'The spruce is covered with snow.'],
  ['latarnia', 'street lamp', 2, ['chimney', 'candle', 'road sign'], ['komin', 'świeczka', 'znak'], 'Latarnia świeci na placu.', 'The street lamp shines in the square.'],
  ['poczta', 'post office', 2, ['bakery', 'inn', 'toyshop'], ['piekarnia', 'gospoda', 'sklep z zabawkami'], 'Pingwin idzie na pocztę.', 'The penguin is going to the post office.'],
  ['piekarnia', 'bakery', 2, ['post office', 'chemist\'s', 'school'], ['poczta', 'apteka', 'szkoła'], 'W piekarni pachnie chlebem.', 'The bakery smells of bread.'],
  ['list', 'letter', 2, ['parcel', 'book', 'stamp'], ['paczka', 'książka', 'znaczek'], 'Mikołaj czyta list.', 'Santa is reading a letter.'],
  ['paczka', 'parcel', 2, ['letter', 'bag', 'stamp'], ['list', 'torba', 'znaczek'], 'Paczka jest ciężka.', 'The parcel is heavy.'],
  ['znaczek', 'stamp', 2, ['envelope', 'coin', 'sticker'], ['koperta', 'moneta', 'naklejka'], 'Na kopercie jest znaczek.', 'There is a stamp on the envelope.'],
  ['koperta', 'envelope', 2, ['stamp', 'box', 'page'], ['znaczek', 'pudełko', 'kartka'], 'List jest w kopercie.', 'The letter is in the envelope.'],
  ['cukierek', 'sweet', 2, ['biscuit', 'apple', 'nut'], ['ciastko', 'jabłko', 'orzech'], 'Elf je cukierka.', 'The elf is eating a sweet.'],
  ['orzech', 'nut', 2, ['apple', 'plum', 'sweet'], ['jabłko', 'śliwka', 'cukierek'], 'Wiewiórka ma orzech.', 'The squirrel has a nut.'],
  ['wilk', 'wolf', 2, ['fox', 'dog', 'bear'], ['lis', 'pies', 'niedźwiedź'], 'Wilk wyje w nocy.', 'The wolf howls at night.'],
  ['zamarznięty', 'frozen', 2, ['melted', 'wet', 'warm'], ['roztopiony', 'mokry', 'ciepły'], 'Staw jest zamarznięty.', 'The pond is frozen.'],
  ['lodowisko', 'ice rink', 2, ['ski slope', 'swimming pool', 'playground'], ['stok', 'basen', 'plac zabaw'], 'Idziemy na lodowisko.', 'We are going to the ice rink.'],
  ['stajnia', 'stable', 2, ['garage', 'kitchen', 'cellar'], ['garaż', 'kuchnia', 'piwnica'], 'Renifery śpią w stajni.', 'The reindeer sleep in the stable.'],
  ['gospoda', 'inn', 2, ['post office', 'church', 'castle'], ['poczta', 'kościół', 'zamek'], 'Paweł je obiad w gospodzie.', 'Paweł is having lunch at the inn.'],

  ['kulig', 'sleigh ride', 3, ['snowball fight', 'ski race', 'ice rink'], ['bitwa na śnieżki', 'wyścig', 'lodowisko'], 'Jedziemy na kulig.', 'We are going on a sleigh ride.'],
  ['bitwa na śnieżki', 'snowball fight', 3, ['sleigh ride', 'ski race', 'ice hockey'], ['kulig', 'wyścig', 'hokej'], 'Elfy wygrały bitwę na śnieżki.', 'The elves won the snowball fight.'],
  ['zaspa', 'snowdrift', 3, ['icicle', 'puddle', 'snowflake'], ['sopel', 'kałuża', 'płatek śniegu'], 'Pies wpadł w zaspę.', 'The dog fell into a snowdrift.'],
  ['zamieć', 'snowstorm', 3, ['thaw', 'fog', 'frost'], ['odwilż', 'mgła', 'mróz'], 'W nocy była zamieć.', 'There was a snowstorm in the night.'],
  ['odwilż', 'thaw', 3, ['frost', 'snowstorm', 'drought'], ['mróz', 'zamieć', 'susza'], 'Po odwilży jest dużo kałuż.', 'After the thaw there are many puddles.'],
  ['szron', 'hoarfrost', 3, ['dew', 'snowflake', 'mist'], ['rosa', 'płatek śniegu', 'mgła'], 'Szron pokrył gałęzie.', 'Hoarfrost covered the branches.'],
  ['kominiarz', 'chimney sweep', 3, ['baker', 'postman', 'carpenter'], ['piekarz', 'listonosz', 'stolarz'], 'Kominiarz stoi na dachu.', 'The chimney sweep is standing on the roof.'],
  ['listonosz', 'postman', 3, ['baker', 'chimney sweep', 'shop assistant'], ['piekarz', 'kominiarz', 'sprzedawca'], 'Listonosz przynosi paczki.', 'The postman brings parcels.'],
  ['stolarz', 'carpenter', 3, ['baker', 'painter', 'tailor'], ['piekarz', 'malarz', 'krawiec'], 'Stolarz robi sanki.', 'The carpenter is making a sledge.'],
  ['karp', 'carp', 3, ['trout', 'herring', 'pike'], ['pstrąg', 'śledź', 'szczupak'], 'Karp pływa w wannie.', 'The carp is swimming in the bathtub.'],
  ['makowiec', 'poppy seed cake', 3, ['cheesecake', 'gingerbread', 'apple pie'], ['sernik', 'piernik', 'szarlotka'], 'Babcia piecze makowiec.', 'Grandma is baking a poppy seed cake.'],
  ['pierogi', 'dumplings', 3, ['pancakes', 'noodles', 'cabbage rolls'], ['naleśniki', 'kluski', 'gołąbki'], 'Na Wigilię jemy pierogi z kapustą.', 'On Christmas Eve we eat dumplings with cabbage.'],
  ['pasterka', 'Midnight Mass', 3, ['Christmas carol', 'Christmas Eve', 'Christmas wafer'], ['kolęda', 'Wigilia', 'opłatek'], 'O północy idziemy na pasterkę.', 'At midnight we go to Midnight Mass.'],
  ['jemioła', 'mistletoe', 3, ['holly', 'ivy', 'heather'], ['ostrokrzew', 'bluszcz', 'wrzos'], 'Jemioła wisi nad drzwiami.', 'Mistletoe hangs above the door.'],
  ['kolędnicy', 'carol singers', 3, ['dancers', 'firefighters', 'neighbours'], ['tancerze', 'strażacy', 'sąsiedzi'], 'Kolędnicy pukają do drzwi.', 'The carol singers knock at the door.'],
  ['szopka', 'nativity scene', 3, ['doll\'s house', 'castle', 'Christmas market'], ['domek dla lalek', 'zamek', 'jarmark'], 'Szopka stoi w kościele.', 'The nativity scene stands in the church.'],
  ['sylwester', 'New Year\'s Eve', 3, ['Christmas Eve', 'Easter', 'birthday'], ['Wigilia', 'Wielkanoc', 'urodziny'], 'W sylwestra są fajerwerki.', 'On New Year\'s Eve there are fireworks.'],
  ['rozpakować', 'to unwrap', 3, ['to wrap', 'to send', 'to hide'], ['zapakować', 'wysłać', 'schować'], 'Rozpakuj prezent!', 'Unwrap the present!'],
  ['zapakować', 'to wrap', 3, ['to unwrap', 'to buy', 'to carry'], ['rozpakować', 'kupić', 'nieść'], 'Elf musi zapakować prezent.', 'The elf has to wrap the present.'],
  ['ubierać choinkę', 'to decorate the Christmas tree', 3, ['to cut down a tree', 'to water the flowers', 'to light a fire'], ['ściąć drzewo', 'podlewać kwiaty', 'rozpalić ogień'], 'Dzieci ubierają choinkę.', 'The children are decorating the Christmas tree.']
];

const VOCABULARY_XMAS_QUESTIONS = XMAS_WORDS.reduce(function(out, w, i) {
  const no = ('00' + (i + 1)).slice(-3);
  const at = i % 4;              // where the right answer stands in the data; it is shuffled when asked
  function among(right, wrong) {
    const all = wrong.slice();
    all.splice(at, 0, right);
    return all;
  }
  const explanation = w[0].charAt(0).toUpperCase() + w[0].slice(1) + ' = ' + w[1] + '. ' + w[5] + ' (' + w[6] + ')';
  out.push({
    id: 'xmas_' + no, pair: 'xmas_' + no, difficulty: w[2], category: 'vocabulary', tag: 'xmas',
    prompt: 'What does the Polish word "' + w[0] + '" mean?',
    options: among(w[1], w[3]), correctIndex: at, explanation: explanation
  });
  out.push({
    id: 'xmas_rev_' + no, pair: 'xmas_' + no, difficulty: w[2], category: 'vocabulary_reverse', tag: 'xmas',
    prompt: 'How do you say "' + w[1] + '" in Polish?',
    options: among(w[0], w[4]), correctIndex: at, explanation: explanation
  });
  return out;
}, []);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { XMAS_WORDS, VOCABULARY_XMAS_QUESTIONS };
}
