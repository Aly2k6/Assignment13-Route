// Quiz owns the game state, API requests, scoring, and local leaderboard.
export default class Quiz {
  static API_URL = 'https://opentdb.com/api.php';
  static SCORE_KEY = 'quizMasterHighScores';

  constructor(category, difficulty, numberOfQuestions, playerName) {
    this.category = category;
    this.difficulty = difficulty;
    this.numberOfQuestions = numberOfQuestions;
    this.playerName = playerName;
    this.score = 0;
    this.questions = [];
    this.currentQuestionIndex = 0;
    this.abortController = null;
  }

  buildApiUrl() {
    const params = new URLSearchParams({
      amount: String(this.numberOfQuestions),
      difficulty: this.difficulty,
      encode: 'url3986'
    });
    if (this.category) params.set('category', this.category);
    // Omitting 'type' allows the API to return both True/False and MCQs.
    return `${Quiz.API_URL}?${params.toString()}`;
  }

  async getQuestions() {
    this.abortController = new AbortController();
    const timeout = setTimeout(() => this.abortController.abort(), 15000);
    try {
      const response = await fetch(this.buildApiUrl(), {
        signal: this.abortController.signal,
        headers: { Accept: 'application/json' }
      });
      if (!response.ok) throw new Error('The trivia server is unavailable. Please try again.');
      const data = await response.json();
      if (data.response_code === 1) {
        throw new Error('There are not enough questions for these settings. Try fewer rounds or another category.');
      }
      if (data.response_code === 5) {
        throw new Error('Too many requests. The trivia API allows one request every 5 seconds. Please retry shortly.');
      }
      if (data.response_code !== 0 || !Array.isArray(data.results)) {
        throw new Error('Could not load questions. Please change your settings and try again.');
      }
      if (data.results.length !== this.numberOfQuestions) {
        throw new Error('The API returned fewer questions than requested. Try fewer rounds.');
      }
      this.questions = data.results;
      this.currentQuestionIndex = 0;
      this.score = 0;
      return this.questions;
    } catch (error) {
      if (error.name === 'AbortError') throw new Error('Loading timed out. Check your connection and try again.');
      if (error instanceof TypeError) throw new Error('Cannot reach the trivia API. Check your connection and try again.');
      throw error;
    } finally {
      clearTimeout(timeout);
    }
  }

  incrementScore() { this.score += 1; }
  getCurrentQuestion() { return this.questions[this.currentQuestionIndex] ?? null; }
  nextQuestion() { this.currentQuestionIndex += 1; return !this.isComplete(); }
  isComplete() { return this.currentQuestionIndex >= this.questions.length; }
  getScorePercentage() { return Math.round((this.score / this.numberOfQuestions) * 100); }

  getHighScores() {
    try {
      const scores = JSON.parse(localStorage.getItem(Quiz.SCORE_KEY) || '[]');
      return Array.isArray(scores) ? scores.filter(item =>
        item && typeof item.name === 'string' && Number.isFinite(item.percentage)
      ) : [];
    } catch { return []; }
  }

  isHighScore() {
    const scores = this.getHighScores();
    return scores.length < 10 || this.getScorePercentage() > scores[scores.length - 1].percentage;
  }

  saveHighScore() {
    const scores = this.getHighScores();
    const result = {
      name: this.playerName,
      score: this.score,
      total: this.numberOfQuestions,
      percentage: this.getScorePercentage(),
      difficulty: this.difficulty,
      date: new Date().toISOString()
    };
    scores.push(result);
    scores.sort((a, b) => b.percentage - a.percentage || b.score - a.score || b.date.localeCompare(a.date));
    const topTen = scores.slice(0, 10);
    try { localStorage.setItem(Quiz.SCORE_KEY, JSON.stringify(topTen)); }
    catch { /* The quiz still works when storage is disabled. */ }
    return topTen;
  }

  static escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, ch => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[ch]));
  }

  endQuiz() {
    const isRecord = this.isHighScore();
    const leaderboard = this.saveHighScore();
    const percent = this.getScorePercentage();
    const rows = leaderboard.map((entry, index) => `
      <li class="leaderboard-item ${['gold', 'silver', 'bronze'][index] || ''}">
        <span class="leaderboard-rank">#${index + 1}</span>
        <span class="leaderboard-name">${Quiz.escapeHtml(entry.name)}</span>
        <span class="leaderboard-score">${entry.percentage}%</span>
      </li>`).join('');
    return `
      <section class="game-card results-card" aria-label="Quiz results">
        <h2 class="results-title">Quiz Complete!</h2>
        <p class="results-score-display">${this.score}/${this.numberOfQuestions}</p>
        <p class="results-percentage">${percent}% Accuracy · Well played, ${Quiz.escapeHtml(this.playerName)}!</p>
        ${isRecord ? '<div class="new-record-badge"><i class="fa-solid fa-star"></i> New High Score!</div>' : ''}
        <div class="leaderboard">
          <h3 class="leaderboard-title"><i class="fa-solid fa-trophy"></i> Leaderboard</h3>
          <ol class="leaderboard-list">${rows}</ol>
        </div>
        <div class="action-buttons">
          <button type="button" class="btn-restart" id="playAgain"><i class="fa-solid fa-rotate-right"></i> Play Again</button>
        </div>
      </section>`;
  }
}
