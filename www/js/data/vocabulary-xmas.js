/**
 * Christmas words, asked only in Santa's village (ProtoXmas adds them to the
 * question pool). Each entry of XMAS_WORDS makes two questions: what the
 * Polish word means, and which Polish word is the English one.
 * [polish, english, difficulty, three wrong English answers, three wrong Polish answers, example, its translation]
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
  ['łańcuch', 'paper chain', 3, ['tablecloth', 'shoelace', 'curtain'], ['obrus', 'sznurówka', 'zasłona'], 'Łańcuch wisi na choince.', 'A paper chain hangs on the Christmas tree.'],
  ['uprząż', 'harness', 3, ['collar', 'saddle', 'whip'], ['obroża', 'siodło', 'smycz'], 'Pies ma czerwoną uprząż.', 'The dog has a red harness.'],
  ['zaprzęg', 'dog team', 3, ['stable', 'race', 'forest path'], ['stajnia', 'wyścig', 'ścieżka'], 'Zaprzęg ma pięć psów.', 'The team has five dogs.']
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
    id: 'xmas_' + no, difficulty: w[2], category: 'vocabulary', tag: 'xmas',
    prompt: 'What does the Polish word "' + w[0] + '" mean?',
    options: among(w[1], w[3]), correctIndex: at, explanation: explanation
  });
  out.push({
    id: 'xmas_rev_' + no, difficulty: w[2], category: 'vocabulary_reverse', tag: 'xmas',
    prompt: 'How do you say "' + w[1] + '" in Polish?',
    options: among(w[0], w[4]), correctIndex: at, explanation: explanation
  });
  return out;
}, []);

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { XMAS_WORDS, VOCABULARY_XMAS_QUESTIONS };
}
