// get involved page, grouped by where a message goes: four github issue forms
// (.github/ISSUE_TEMPLATE), one email/contact block, then the ways to help without writing

const REPO = 'https://github.com/canutoth/carapace';
const GITHUB_PROFILE = 'https://github.com/canutoth';
const EMAIL = ['canutoeotheo', 'gmail.com'].join('@'); // split so it isnt one plain string in the source

// github's mark (octicons mark-github), filled with the text colour
const GITHUB_MARK = '<svg viewBox="0 0 16 16" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.37A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"/></svg>';

// [issue template, icon, title, one line]. the forms themselves ask for the details
const ISSUES = [
  ['bug.yml', '🐞', 'Report a bug', 'A broken page, something that looks off, or a photo of the wrong turtle.'],
  ['improvement.yml', '💡', 'Suggest an idea', 'New questions, features or clearer wording. Small things too.'],
  ['species.yml', '🐢', 'Fix a species', 'A missing species, a recent split, an outdated range or IUCN status. Bring a source.'],
  ['model.yml', '🧮', 'Improve the model', 'Ideas for the traits, the scoring or the training, ideally with a test.'],
];

const tile = ([template, icon, title, text]) => `<a class="issue-tile" href="${REPO}/issues/new?template=${template}" target="_blank" rel="noopener">
    <span class="issue-ico" aria-hidden="true">${icon}</span>
    <span><strong>${title}</strong><span class="muted">${text}</span></span>
    <span class="issue-go" aria-hidden="true">↗</span>
  </a>`;

export function viewInvolved(main) {
  document.title = 'Get involved · Carapace';
  main.innerHTML = `<div class="narrow prose" style="padding:48px 0">
    <h1>Get involved</h1>
    <p class="lead-text">Carapace is a one-person side project, and every report, source and idea makes it better.</p>

    <h2>Open an issue</h2>
    <p class="muted">Each one opens a short form on <a href="${REPO}" target="_blank" rel="noopener">GitHub</a>, where the code lives (free account needed).</p>
    <div class="issue-grid">${ISSUES.map(tile).join('')}</div>

    <section class="write-me">
      <h2>Or just write to me</h2>
      <p>Feedback on the quiz or your result, questions, anything from the list above if you’d rather skip GitHub. And turtle pictures, especially turtle pictures: say which species and where, if you know. Plushies, drawings, fun facts and documentary tips are welcome too.</p>
      <div class="write-me-actions">
        <a class="btn icon-btn" href="mailto:${EMAIL}?subject=${encodeURIComponent('Carapace')}" aria-label="Email me" title="${EMAIL}"><span aria-hidden="true">✉️</span></a>
        <a class="btn icon-btn" href="${GITHUB_PROFILE}" target="_blank" rel="noopener" aria-label="GitHub" title="GitHub">${GITHUB_MARK}</a>
      </div>
    </section>

    <h2>Without writing anything</h2>
    <p>Rate your match on your result page, or tell it which turtle you really are: that feedback retrains the model every night. You can also leave a comment on any species in the <a href="#/catalog">field guide</a>.</p>
    <p><a class="btn" href="#/quiz">Take the quiz →</a></p>
  </div>`;
}
