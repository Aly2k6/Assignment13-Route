// Question handles exactly one round: rendering, mouse/keyboard, timer and feedback.
export default class Question {
  constructor(quiz, container, onQuizEnd, sound) {
    this.quiz = quiz;
    this.container = container;
    this.onQuizEnd = onQuizEnd;
    this.sound = sound;
    this.questionData = quiz.getCurrentQuestion();
    this.index = quiz.currentQuestionIndex;
    this.question = this.decodeHtml(this.questionData.question);
    this.correctAnswer = this.decodeHtml(this.questionData.correct_answer);
    this.category = this.decodeHtml(this.questionData.category);
    this.wrongAnswers = this.questionData.incorrect_answers.map(answer => this.decodeHtml(answer));
    this.allAnswers = this.shuffleAnswers();
    this.answered = false;
    this.timerInterval = null;
    this.transitionTimeout = null;
    this.timeRemaining = 15;
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.cancelled = false;
  }

  decodeHtml(value) {
    // With encode=url3986, questions are URL-encoded rather than HTML-encoded.
    let decoded = String(value);
    try { decoded = decodeURIComponent(decoded); } catch { /* Keep the original value. */ }
    const documentFragment = new DOMParser().parseFromString(decoded, 'text/html');
    return documentFragment.documentElement.textContent || '';
  }

  shuffleAnswers() {
    const answers = [this.correctAnswer, ...this.wrongAnswers];
    for (let i = answers.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [answers[i], answers[j]] = [answers[j], answers[i]];
    }
    return answers;
  }

  getProgress() { return Math.round(((this.index + 1) / this.quiz.numberOfQuestions) * 100); }

  displayQuestion() {
    const escape = text => this.quiz.constructor.escapeHtml(text);
    const current = this.index + 1;
    const total = this.quiz.numberOfQuestions;
    const answers = this.allAnswers.map((answer, index) => `
      <button type="button" class="answer-btn" data-index="${index}" aria-label="Answer ${index + 1}: ${escape(answer)}">
        <span class="answer-key">${index + 1}</span><span class="answer-text">${escape(answer)}</span>
      </button>`).join('');

    this.container.innerHTML = `
      <section class="game-card question-card" aria-label="Question ${current} of ${total}">
        <div class="xp-bar-container">
          <div class="xp-bar-header">
            <span class="xp-label"><i class="fa-solid fa-bolt"></i> Progress</span>
            <span class="xp-value">Round ${current}/${total}</span>
          </div>
          <div class="xp-bar" role="progressbar" aria-label="Quiz progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${this.getProgress()}">
            <div class="xp-bar-fill" style="width: ${this.getProgress()}%"></div>
          </div>
        </div>
        <div class="stats-row">
          <div class="stat-badge category"><i class="fa-solid fa-bookmark"></i> <span>${escape(this.category)}</span></div>
          <div class="stat-badge difficulty ${escape(this.questionData.difficulty)}"><i class="fa-solid fa-face-smile"></i> <span>${escape(this.questionData.difficulty)}</span></div>
          <div class="stat-badge timer" id="timerBadge"><i class="fa-solid fa-stopwatch"></i> <span class="timer-value" id="timerValue">15</span>s</div>
          <div class="stat-badge counter"><i class="fa-solid fa-gamepad"></i> <span>${current}/${total}</span></div>
        </div>
        <h2 class="question-text">${escape(this.question)}</h2>
        <div class="answers-grid">${answers}</div>
        <p class="keyboard-hint"><i class="fa-regular fa-keyboard"></i> Press 1–${this.allAnswers.length} to select</p>
        <div class="question-feedback" id="questionFeedback" aria-live="polite"></div>
        <div class="score-panel"><div class="score-item"><div class="score-item-label">Score</div>
          <div class="score-item-value" id="liveScore">${this.quiz.score}</div></div></div>
      </section>`;
    this.addEventListeners();
    this.startTimer();
  }

  addEventListeners() {
    this.container.querySelectorAll('.answer-btn').forEach(button => {
      button.addEventListener('click', () => this.checkAnswer(button));
    });
    window.addEventListener('keydown', this.handleKeyDown);
  }

  handleKeyDown(event) {
    if (this.answered || this.cancelled || event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    const index = Number(event.key) - 1;
    if (!['1', '2', '3', '4'].includes(event.key) || index >= this.allAnswers.length) return;
    event.preventDefault();
    const button = this.container.querySelector(`.answer-btn[data-index="${index}"]`);
    if (button) this.checkAnswer(button);
  }

  removeEventListeners() { window.removeEventListener('keydown', this.handleKeyDown); }

  startTimer() {
    // Deadline ensures time stays correct when the browser tab loses focus.
    const deadline = Date.now() + 15000;
    this.timerInterval = window.setInterval(() => {
      if (this.answered || this.cancelled) return;
      this.timeRemaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      const timer = this.container.querySelector('#timerValue');
      const badge = this.container.querySelector('#timerBadge');
      if (timer) timer.textContent = this.timeRemaining;
      if (badge) badge.classList.toggle('warning', this.timeRemaining <= 5);
      if (this.timeRemaining <= 0) this.handleTimeUp();
    }, 100);
  }

  stopTimer() {
    if (this.timerInterval !== null) window.clearInterval(this.timerInterval);
    this.timerInterval = null;
  }

  lockAnswers() {
    this.container.querySelectorAll('.answer-btn').forEach(button => {
      button.disabled = true;
      button.setAttribute('aria-disabled', 'true');
    });
  }

  handleTimeUp() {
    if (this.answered || this.cancelled) return;
    this.answered = true;
    this.stopTimer();
    this.removeEventListeners();
    this.lockAnswers();
    this.highlightCorrectAnswer();
    this.sound.timeUp();
    this.container.querySelector('#questionFeedback').innerHTML =
      '<div class="time-up-message"><i class="fa-solid fa-clock"></i> Time’s Up!</div>';
    this.animateQuestion(350);
  }

  checkAnswer(choiceElement) {
    if (this.answered || this.cancelled) return;
    this.answered = true;
    this.stopTimer();
    this.removeEventListeners();
    const selected = this.allAnswers[Number(choiceElement.dataset.index)];
    const correct = selected === this.correctAnswer;
    const feedback = this.container.querySelector('#questionFeedback');
    this.lockAnswers();
    if (correct) {
      choiceElement.classList.add('correct');
      this.quiz.incrementScore();
      this.container.querySelector('#liveScore').textContent = this.quiz.score;
      this.sound.correct();
      feedback.innerHTML = '<div class="answer-feedback success"><i class="fa-solid fa-circle-check"></i> Correct! +1 point</div>';
      this.addConfetti(choiceElement);
    } else {
      choiceElement.classList.add('wrong');
      this.highlightCorrectAnswer();
      this.sound.wrong();
      feedback.innerHTML = '<div class="answer-feedback failure"><i class="fa-solid fa-circle-xmark"></i> Not quite! The correct answer is highlighted.</div>';
    }
    this.animateQuestion(350);
  }

  addConfetti(button) {
    const colors = ['#39ff14', '#00f5ff', '#ffea00', '#ff2d95'];
    for (let i = 0; i < 10; i++) {
      const bit = document.createElement('span');
      bit.className = 'confetti-bit';
      bit.style.setProperty('--dx', `${(Math.random() - 0.5) * 190}px`);
      bit.style.setProperty('--dy', `${-30 - Math.random() * 100}px`);
      bit.style.backgroundColor = colors[i % colors.length];
      bit.style.left = `${35 + Math.random() * 30}%`;
      button.append(bit);
    }
  }

  highlightCorrectAnswer() {
    this.container.querySelectorAll('.answer-btn').forEach(button => {
      const answer = this.allAnswers[Number(button.dataset.index)];
      if (answer === this.correctAnswer) button.classList.add('correct-reveal');
      else if (!button.classList.contains('wrong')) button.classList.add('disabled');
    });
  }

  animateQuestion(duration) {
    this.transitionTimeout = window.setTimeout(() => {
      if (this.cancelled) return;
      const card = this.container.querySelector('.question-card');
      if (card) card.classList.add('exit');
      this.transitionTimeout = window.setTimeout(() => {
        if (!this.cancelled) this.getNextQuestion();
      }, duration);
    }, 1200);
  }

  getNextQuestion() {
    this.destroy();
    if (this.quiz.nextQuestion()) {
      new Question(this.quiz, this.container, this.onQuizEnd, this.sound).displayQuestion();
    } else {
      this.onQuizEnd();
    }
  }

  destroy() {
    this.cancelled = true;
    this.stopTimer();
    this.removeEventListeners();
    if (this.transitionTimeout !== null) window.clearTimeout(this.transitionTimeout);
  }
}
