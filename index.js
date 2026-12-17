import Quiz from './quiz.js';
import Question from './question.js';
import SoundEffects from './sound.js';

const form = document.getElementById('quizOptions');
const playerNameInput = document.getElementById('playerName');
const categoryInput = document.getElementById('categoryMenu');
const difficultyInput = document.getElementById('difficultyOptions');
const numberInput = document.getElementById('questionsNumber');
const startButton = document.getElementById('startQuiz');
const container = document.getElementById('questionsContainer');
const soundButton = document.getElementById('soundToggle');
const announcer = document.getElementById('srAnnouncer');
const sound = new SoundEffects();
let currentQuiz = null;
let activeQuestion = null;
let isLoading = false;
let loadId = 0;

function announce(message) { announcer.textContent = message; }

function showLoading() {
  container.innerHTML = `
    <div class="loading-overlay" role="status" aria-label="Loading questions">
      <div class="loading-spinner" aria-hidden="true"></div>
      <p class="loading-text">Loading Questions...</p>
    </div>`;
  announce('Loading questions');
}

function hideLoading() {
  const spinner = container.querySelector('.loading-overlay');
  if (spinner) spinner.remove();
}

function showError(message) {
  const safe = Quiz.escapeHtml(message);
  container.innerHTML = `
    <div class="game-card error-card" role="alert">
      <div class="error-icon"><i class="fa-solid fa-triangle-exclamation"></i></div>
      <h2 class="error-title">Oops! Something went wrong</h2>
      <p class="error-message">${safe}</p>
      <button class="btn-play retry-btn" id="retryQuiz"><i class="fa-solid fa-rotate-right"></i> Try Again</button>
      <button class="btn-text" id="backToSetup">Change Settings</button>
    </div>`;
  document.getElementById('retryQuiz').addEventListener('click', startQuiz);
  document.getElementById('backToSetup').addEventListener('click', resetToStart);
  announce(message);
}

function validateForm() {
  if (!numberInput.value.trim()) return { isValid: false, error: 'Please enter the number of questions (1–50).' };
  const amount = Number(numberInput.value);
  if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
    return { isValid: false, error: 'Choose a whole number between 1 and 50.' };
  }
  return { isValid: true, error: null };
}

function showFormError(message) {
  form.querySelector('.form-error')?.remove();
  const error = document.createElement('div');
  error.className = 'form-error';
  error.setAttribute('role', 'alert');
  error.innerHTML = '<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i>';
  error.append(document.createTextNode(message));
  startButton.before(error);
  announce(message);
  window.setTimeout(() => error.remove(), 3500);
}

function resetToStart() {
  loadId += 1;
  if (currentQuiz?.abortController) currentQuiz.abortController.abort();
  if (activeQuestion) activeQuestion.destroy();
  activeQuestion = null;
  currentQuiz = null;
  isLoading = false;
  startButton.disabled = false;
  form.classList.remove('hidden');
  container.replaceChildren();
  form.querySelector('.form-error')?.remove();
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function finishQuiz() {
  activeQuestion = null;
  container.innerHTML = currentQuiz.endQuiz();
  document.getElementById('playAgain').addEventListener('click', resetToStart);
  announce(`Quiz complete! You scored ${currentQuiz.score} out of ${currentQuiz.numberOfQuestions}.`);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

async function startQuiz() {
  if (isLoading) return;
  if (!form.classList.contains('hidden')) {
    const validation = validateForm();
    if (!validation.isValid) { showFormError(validation.error); return; }
  }
  const previous = currentQuiz;
  const category = previous && form.classList.contains('hidden') ? previous.category : categoryInput.value;
  const difficulty = previous && form.classList.contains('hidden') ? previous.difficulty : difficultyInput.value;
  const amount = previous && form.classList.contains('hidden') ? previous.numberOfQuestions : Number(numberInput.value);
  const playerName = previous && form.classList.contains('hidden') ? previous.playerName : (playerNameInput.value.trim() || 'Player');
  if (activeQuestion) activeQuestion.destroy();
  currentQuiz = new Quiz(category, difficulty, amount, playerName);
  isLoading = true;
  startButton.disabled = true;
  form.classList.add('hidden');
  const request = ++loadId;
  // Unlocking audio here counts as a direct user gesture on modern browsers.
  sound.unlock();
  showLoading();
  const started = performance.now();
  try {
    await currentQuiz.getQuestions();
    // The loading animation should be visible, even with cached responses.
    const remaining = Math.max(0, 450 - (performance.now() - started));
    if (remaining) await new Promise(resolve => setTimeout(resolve, remaining));
    if (request !== loadId) return;
    hideLoading();
    activeQuestion = new Question(currentQuiz, container, finishQuiz, sound);
    activeQuestion.displayQuestion();
    announce('Question 1 of ' + currentQuiz.numberOfQuestions);
  } catch (error) {
    if (request !== loadId) return;
    hideLoading();
    showError(error.message || 'Failed to load questions. Please try again.');
  } finally {
    if (request === loadId) { isLoading = false; startButton.disabled = false; }
  }
}

function updateSoundButton() {
  soundButton.innerHTML = sound.muted
    ? '<i class="fa-solid fa-volume-xmark"></i>'
    : '<i class="fa-solid fa-volume-high"></i>';
  soundButton.setAttribute('aria-label', sound.muted ? 'Unmute sound effects' : 'Mute sound effects');
  soundButton.setAttribute('title', sound.muted ? 'Unmute sound' : 'Mute sound');
  soundButton.setAttribute('aria-pressed', String(sound.muted));
}

updateSoundButton();
soundButton.addEventListener('click', () => { sound.setMuted(!sound.muted); updateSoundButton(); });
form.addEventListener('submit', event => { event.preventDefault(); startQuiz(); });
startButton.addEventListener('click', startQuiz);
