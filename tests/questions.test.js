/**
 * Questions Module Tests
 */

TestRunner.suite('Questions Module', () => {
  // Initialize questions for tests
  Questions.init();

  TestRunner.test('should initialize with questions from data files', () => {
    const stats = Questions.getQuestionStats();
    TestRunner.assert(stats.total > 0, 'Should have questions loaded');
  });

  TestRunner.test('should have vocabulary questions', () => {
    const stats = Questions.getQuestionStats();
    TestRunner.assert(stats.vocabulary > 0, 'Should have vocabulary questions');
  });

  TestRunner.test('should have grammar questions', () => {
    const stats = Questions.getQuestionStats();
    TestRunner.assert(stats.grammar > 0, 'Should have grammar questions');
  });

  TestRunner.test('should have questions at all difficulty levels', () => {
    const stats = Questions.getQuestionStats();
    TestRunner.assert(stats.easy > 0, 'Should have easy questions');
    TestRunner.assert(stats.medium > 0, 'Should have medium questions');
    TestRunner.assert(stats.hard > 0, 'Should have hard questions');
  });

  TestRunner.test('getQuestion should return a question object', () => {
    Questions.resetUsed();
    const question = Questions.getQuestion(1);
    TestRunner.assertTruthy(question, 'Should return a question');
    TestRunner.assertTruthy(question.id, 'Question should have id');
    TestRunner.assertTruthy(question.prompt, 'Question should have prompt');
    TestRunner.assertArray(question.options, 'Question should have options array');
    TestRunner.assert(typeof question.correctIndex === 'number', 'Question should have correctIndex');
  });

  TestRunner.test('getQuestion should respect difficulty parameter', () => {
    Questions.resetUsed();
    const easyQ = Questions.getQuestion(1);
    TestRunner.assert(easyQ.difficulty <= 2, 'Easy question should be difficulty 1 or 2');

    const hardQ = Questions.getQuestion(3);
    TestRunner.assert(hardQ.difficulty >= 2, 'Hard question should be difficulty 2 or 3');
  });

  TestRunner.test('getQuestion should respect category parameter', () => {
    Questions.resetUsed();
    const vocabQ = Questions.getQuestion(1, 'vocabulary');
    TestRunner.assertEqual(vocabQ.category, 'vocabulary', 'Should return vocabulary question');

    const grammarQ = Questions.getQuestion(1, 'grammar');
    TestRunner.assertEqual(grammarQ.category, 'grammar', 'Should return grammar question');
  });

  TestRunner.test('checkAnswer should validate correct answer', () => {
    const question = { correctIndex: 2, options: ['a', 'b', 'c', 'd'] };
    TestRunner.assert(Questions.checkAnswer(question, 2), 'Should return true for correct answer');
    TestRunner.assert(!Questions.checkAnswer(question, 0), 'Should return false for wrong answer');
  });

  TestRunner.test('getCategories should return available categories', () => {
    const categories = Questions.getCategories();
    TestRunner.assertArray(categories, 'Should return array');
    TestRunner.assert(categories.includes('vocabulary'), 'Should include vocabulary');
    TestRunner.assert(categories.includes('grammar'), 'Should include grammar');
  });

  TestRunner.test('getDragonQuestion should return a hard question', () => {
    const question = Questions.getDragonQuestion();
    TestRunner.assertTruthy(question, 'Should return a question');
    TestRunner.assertEqual(question.difficulty, 3, 'Dragon question should be difficulty 3');
  });

  TestRunner.test('getDifficultyForDepth should scale correctly', () => {
    TestRunner.assertEqual(Questions.getDifficultyForDepth(1), 1, 'Depth 1 = difficulty 1');
    TestRunner.assertEqual(Questions.getDifficultyForDepth(7), 1, 'Depth 7 = difficulty 1');
    TestRunner.assertEqual(Questions.getDifficultyForDepth(8), 2, 'Depth 8 = difficulty 2');
    TestRunner.assertEqual(Questions.getDifficultyForDepth(14), 2, 'Depth 14 = difficulty 2');
    TestRunner.assertEqual(Questions.getDifficultyForDepth(15), 3, 'Depth 15 = difficulty 3');
    TestRunner.assertEqual(Questions.getDifficultyForDepth(20), 3, 'Depth 20 = difficulty 3');
  });

  TestRunner.test('used question tracking should work', () => {
    Questions.resetUsed();
    const statsBefore = Questions.getQuestionStats();
    TestRunner.assertEqual(statsBefore.used, 0, 'Should start with 0 used');

    Questions.getQuestion(1);
    const statsAfter = Questions.getQuestionStats();
    TestRunner.assertEqual(statsAfter.used, 1, 'Should have 1 used after getting question');
  });

  TestRunner.test('addQuestions should extend question database', () => {
    const statsBefore = Questions.getQuestionStats();
    const newQuestion = {
      id: 'test_new_001',
      difficulty: 1,
      category: 'vocabulary',
      // shaped like a real vocabulary prompt: it stays in the shared pool,
      // and the next test draws from that pool (a bare 'Test question?' made
      // it fail about one run in 180)
      prompt: 'What does "testowe" mean?',
      options: ['a', 'b', 'c', 'd'],
      correctIndex: 0,
      explanation: 'Testowe = of a test.'     // a later test wants one from whatever it draws
    };

    Questions.addQuestions([newQuestion]);
    const statsAfter = Questions.getQuestionStats();
    TestRunner.assertEqual(statsAfter.total, statsBefore.total + 1, 'Should have one more question');
  });

  TestRunner.test('vocabulary questions should have English prompts', () => {
    Questions.resetUsed();
    const question = Questions.getQuestion(1, 'vocabulary');
    TestRunner.assertTruthy(question.prompt, 'Should have prompt');
    // English prompts start with "What" not Polish "Co" or "Jaki"
    TestRunner.assert(
      question.prompt.startsWith('What'),
      'Vocabulary prompt should be in English (start with "What")'
    );
  });

  TestRunner.test('grammar questions should have sentence field', () => {
    Questions.resetUsed();
    const question = Questions.getQuestion(1, 'grammar');
    TestRunner.assertTruthy(question.prompt, 'Should have prompt');
    TestRunner.assertTruthy(question.sentence, 'Grammar question should have sentence field');
    // Sentence should contain the blank marker
    TestRunner.assert(
      question.sentence.includes('___'),
      'Grammar sentence should contain blank (___)'
    );
  });

  TestRunner.test('questions should have explanations', () => {
    Questions.resetUsed();
    const vocabQ = Questions.getQuestion(1, 'vocabulary');
    TestRunner.assertTruthy(vocabQ.explanation, 'Vocabulary question should have explanation');

    const grammarQ = Questions.getQuestion(1, 'grammar');
    TestRunner.assertTruthy(grammarQ.explanation, 'Grammar question should have explanation');
  });

  TestRunner.test('getQuestion should shuffle options and update correctIndex', () => {
    Questions.resetUsed();

    // Get multiple questions and check that correctIndex always points to correct answer
    for (let i = 0; i < 10; i++) {
      const question = Questions.getQuestion(1);
      const correctAnswer = question.options[question.correctIndex];

      // The correct answer should be a valid option
      TestRunner.assertTruthy(correctAnswer, 'Correct answer should exist at correctIndex');
      TestRunner.assert(
        question.options.includes(correctAnswer),
        'Correct answer should be in options array'
      );
    }
  });

  TestRunner.test('should have vocabulary_reverse questions', () => {
    Questions.init();
    const stats = Questions.getQuestionStats();
    TestRunner.assert(stats.vocabulary_reverse > 0, 'Should have vocabulary_reverse questions');
  });

  TestRunner.test('vocabulary_reverse count should match vocabulary count', () => {
    Questions.init();
    const stats = Questions.getQuestionStats();
    TestRunner.assertEqual(stats.vocabulary_reverse, stats.vocabulary, 'vocabulary_reverse count should equal vocabulary count');
  });

  TestRunner.test('vocabulary_reverse questions should exist at all difficulty levels', () => {
    Questions.init();
    Questions.resetUsed();
    const revQuestions = typeof VOCABULARY_REVERSE_QUESTIONS !== 'undefined' ? VOCABULARY_REVERSE_QUESTIONS : [];
    const easy = revQuestions.filter(q => q.difficulty === 1);
    const medium = revQuestions.filter(q => q.difficulty === 2);
    const hard = revQuestions.filter(q => q.difficulty === 3);
    TestRunner.assert(easy.length > 0, 'Should have easy vocabulary_reverse questions');
    TestRunner.assert(medium.length > 0, 'Should have medium vocabulary_reverse questions');
    TestRunner.assert(hard.length > 0, 'Should have hard vocabulary_reverse questions');
  });

  TestRunner.test('vocabulary_reverse prompts should ask how to say in Polish', () => {
    Questions.init();
    Questions.resetUsed();
    const question = Questions.getQuestion(1, 'vocabulary_reverse');
    TestRunner.assertTruthy(question, 'Should return a vocabulary_reverse question');
    TestRunner.assert(
      question.prompt.startsWith('How do you say'),
      'vocabulary_reverse prompt should start with "How do you say"'
    );
  });

  TestRunner.test('getQuestion should randomize option order', () => {
    // Reset and get the same question multiple times by re-initializing
    // to check if options are shuffled differently
    const positions = [];

    for (let i = 0; i < 20; i++) {
      Questions.init();
      Questions.resetUsed();
      const question = Questions.getQuestion(1, 'vocabulary');
      positions.push(question.correctIndex);
    }

    // Check that not all positions are the same (would be extremely unlikely if shuffled)
    const uniquePositions = new Set(positions);
    TestRunner.assert(
      uniquePositions.size > 1,
      'Correct answer should appear in different positions across multiple calls'
    );
  });

  TestRunner.test('a word just asked does not come back, nor its other half, even once every question has been asked', () => {
    Questions.init();
    Questions.addQuestions(VOCABULARY_XMAS_QUESTIONS);
    // a snowball fight and a rematch or two: hard Christmas words, far more of them than there are
    var keys = [];
    for (var i = 0; i < 200; i++) {
      var q = Questions.getQuestion(3, null, false, { tag: 'xmas', exact: true });
      keys.push(q.id.replace('_rev', ''));
    }
    var hard = XMAS_WORDS.filter(function(w) { return w[2] === 3; }).length;
    TestRunner.assert(hard >= 20, 'enough hard Christmas words for a fight and its rematches: ' + hard);
    for (var k = 1; k < keys.length; k++) {
      var back = keys.slice(Math.max(0, k - 10), k);
      TestRunner.assert(back.indexOf(keys[k]) === -1, 'word ' + keys[k] + ' asked again within ten, at ' + k);
    }
    Questions.init();
  });

  TestRunner.test('with only a few questions left to draw from, one still comes', () => {
    Questions.init();
    var few = [0, 1].map(function(n) {
      return { id: 'few_' + n, difficulty: 1, category: 'vocabulary', tag: 'few', prompt: 'p', options: ['a', 'b', 'c', 'd'], correctIndex: 0 };
    });
    Questions.addQuestions(few);
    for (var i = 0; i < 6; i++) TestRunner.assert(Questions.getQuestion(1, null, false, { tag: 'few' }), 'a question at draw ' + i);
    Questions.init();
  });
});
