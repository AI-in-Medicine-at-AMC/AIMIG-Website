(() => {
  const count = value => String(value).padStart(2,'0');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const credits = document.querySelector('#attribution');
  document.querySelector('#credits').onclick = () => credits.showModal();
  const sections = [...document.querySelectorAll('.chapter')];
  const nav = [...document.querySelectorAll('.rail a')];
  const hint = document.querySelector('.rotate-tip');
  const copy = sections.map(section => section.querySelector('.copy'));
  // Keep the fixed hint from obscuring event details or links on short screens.
  function positionHint() {
    const tip = hint.getBoundingClientRect();
    const overlap = innerWidth > 820 && copy.some(block => {
      const rect = block.getBoundingClientRect();
      return rect.bottom > tip.top - 12 && rect.top < tip.bottom + 12 &&
        rect.right > tip.left && rect.left < tip.right;
    });
    hint.style.visibility = overlap ? 'hidden' : '';
  }
  let current;
  function active(){
    positionHint();
    const index = Math.max(0, sections.filter(section => section.getBoundingClientRect().top <= innerHeight * .5).length - 1);
    if (current === index) return;
    current = index;
    nav.forEach((link,i) => {
      if (i === index) link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    const sectionLink = document.querySelector('#main-nav [aria-current]');
    sectionLink?.removeAttribute('aria-current');
    document.querySelector('#main-nav a[href="#' + sections[index].id + '"]')?.setAttribute('aria-current', 'location');
  }
  active();
  window.addEventListener('scroll',active,{passive:true});
  window.addEventListener('resize',active);
  const resize = new ResizeObserver(active);
  sections.forEach(section => resize.observe(section));
  resize.observe(hint);
  // Resuming motion must not replay the page entrance.
  document.querySelector('#motion').addEventListener('click', () => {
    document.documentElement.classList.add('entered');
  }, {once:true});
  // Keep the same numbering as the standalone Second Opinion deck.
  const questions = [
    "Should a hospital fill a vacancy if AI can cover the work?",
    "Who gets to do more with AI?",
    "Who gets the hour an AI scribe gives back?",
    "Who practices medicine when a company sets the defaults?",
    "Can declining an AI consult become bad medicine?",
    "Would you open an AI-only clinic where no clinician is available?",
    "Should anyone be able to see an AI therapist alone?",
    "Who decides a case is simple enough for autonomous care?",
    "What counts as fair when a model helps groups unequally?",
    "Should an insurer’s AI be allowed to say no?",
    "Who owns the value in a patient’s record?",
    "An AI-guided decision causes harm. Who answers?",
    "Is there a clinical decision AI should never make?",
    "What must a doctor still be able to do unaided?",
    "When is an AI-assisted answer a student’s own?",
    "What comes out of medical school to make room for AI?"
  ];
  const shuffle = document.querySelector('.shuffle');
  const question = document.querySelector('.question');
  const debateLink = document.querySelector('.debate-actions a');
  let remaining = [];
  shuffle.addEventListener('click', () => {
    if (!remaining.length) remaining = questions.filter(text => text !== question.textContent);
    const [next] = remaining.splice(Math.floor(Math.random() * remaining.length), 1);
    question.textContent = next;
    debateLink.hash = 'q/' + count(questions.indexOf(next) + 1);
    if (!reducedMotion.matches) {
      question.animate([{opacity: .4, transform: 'translateY(3px)'}, {opacity: 1, transform: 'none'}], 260);
    }
  });
  shuffle.hidden = false;

  const albany = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit'
  });
  function markEvents() {
    const {year, month, day} = Object.fromEntries(albany.formatToParts().map(part => [part.type, part.value]));
    const today = [year, month, day].join('-');
    document.querySelectorAll('.event').forEach(event => {
      const date = event.querySelector('time').dateTime;
      const status = event.querySelector('.event-status');
      status.textContent = date < today ? 'Past' : date === today ? 'Today' : 'Upcoming';
      status.classList.toggle('upcoming', date >= today);
      status.hidden = false;
    });
  }
  markEvents();
  window.addEventListener('pageshow', markEvents);
  document.addEventListener('visibilitychange', markEvents);
  setInterval(markEvents, 60000);
})();
