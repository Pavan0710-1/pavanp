(() => {
  document.querySelectorAll('.extra-work').forEach(panel=>{
    panel.addEventListener('toggle',()=>window.dispatchEvent(new Event('resize')));
  });
  const desk = document.querySelector('.project-desk');
  const cover = desk.querySelector('.desk-cover');
  const title = cover.querySelector('strong');
  const caption = desk.querySelector('.desk-caption p');
  const link = desk.querySelector('.desk-caption a');
  const options = [...desk.querySelectorAll('[data-study-choice]')];
  let animation;

  desk.addEventListener('click', event => {
    const choice = event.target.closest('[data-study-choice]');
    if (choice && choice.getAttribute('aria-pressed') !== 'true') {
      options.forEach(button => button.setAttribute('aria-pressed', String(button === choice)));
      cover.dataset.study = choice.dataset.studyChoice;
      title.textContent = choice.dataset.title;
      caption.textContent = choice.dataset.caption;
      link.dataset.project = choice.textContent;
      animation?.cancel();
      if (!document.documentElement.classList.contains('pp-rm') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        animation = cover.querySelector('.desk-glyph').animate(
          [{transform:'translateX(12%) rotate(-15deg)'}, {transform:'translateX(0) rotate(-32deg)'}],
          {duration:520, easing:'cubic-bezier(.2,.8,.2,1)'}
        );
      }
    }
    if (event.target.closest('.desk-jump')) {
      const filter = document.querySelector('.show-filters');
      filter.focus({preventScroll:true});
      filter.scrollIntoView({block:'center', behavior:'instant'});
    }
  });

  document.querySelector('.work-skip')?.addEventListener('click', () => {
    const filter = document.querySelector('.show-filters');
    if (!filter) return;
    filter.focus({preventScroll:true});
    filter.scrollIntoView({
      block:'start',
      behavior:document.documentElement.classList.contains('pp-rm') || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
    });
  });
})();
