// Default English copy for every user-facing string (design "Copy keys").
// Plain everyday words, no engine terms. Apps override through `config.copy` or the `copy` prop.
// `prompt` and `hint.first` are empty on purpose: the prompt line is hidden when empty, and an
// empty `hint.first` falls back to `config.app.instruction` in `resolveCopy`.
export const defaultCopy = {
  prompt: "",
  "hint.first": "",
  "hint.position": "{position} / {total}",
  "list.and": "and",

  "progress.label": "Cards finished",
  "progress.value": "{answered} of {total} cards finished",
  "card.label": "Card {position} of {total}: {title}",

  "stats.label": "Your progress",
  "stat.points.label": "Score",
  "stat.points.sentence": "Score: {value}",
  "stat.streak.label": "Streak",
  "stat.streak.sentence": "Streak: {value} in a row",
  "stat.bestStreak.label": "Best",
  "stat.bestStreak.sentence": "Best streak: {value} in a row",
  "stat.remaining.label": "Left",
  "stat.remaining.sentence": "Cards left: {value}",
  "stat.answered.label": "Done",
  "stat.answered.sentence": "Cards answered: {value}",
  "stat.trait.sentence": "{label}: {percent} percent. 50 percent is neutral.",
  "stat.trait.unseen.sentence": "{label}: not seen yet.",

  "preview.up": "{action}: {traits} go up",
  "preview.down": "{action}: {traits} go down",

  // The feedback title gets its full stop from CSS (.sk-fb-title::after), so these end without one.
  "feedback.correct": "Correct",
  "feedback.wrong": "Not quite",
  "feedback.answer": "It is {answer}.",
  "feedback.up": "{traits} went up.",
  "feedback.down": "{traits} went down a little.",
  "feedback.none": "Nothing changed.",
  "feedback.why": "Why?",
  "feedback.next": "Next",

  "announce.correct": "{card}: correct. {card} is {answer}. Score {points}. Streak {streak} in a row.",
  "announce.wrong": "{card}: not quite. {card} is {answer}. Score {points}.",
  "announce.why": "Press the Why button to hear why.",
  "announce.preference": "{card}: {action}. {changes}.",
  "announce.change.up": "{trait} up {delta}",
  "announce.change.down": "{trait} down {delta}",
  "announce.change.none": "{trait} unchanged",
  "announce.next": "Next: {card}.",
  "announce.last": "That was the last card.",

  "results.title": "Results",
  // Variables: {answered} {total} always; {correct} {points} with a score-summary section;
  // {archetype} (name) with a trait-profile section. Absent ones render empty. See resultsAnnounceVars.
  "results.announce": "Results are ready.",
  "results.restart": "Play again",
  "results.exit": "All games",
  "results.score.title": "Your score",
  "results.score.value": "{correct} / {answered}",
  "results.score.caption": "Cards answered right.",
  "results.score.high": "Great sorting!",
  "results.score.mid": "Nice work!",
  "results.score.low": "Let us look at the tricky ones.",
  "results.score.streak": "Longest streak: {bestStreak} in a row.",
  "results.review.title": "Review these",
  "results.review.item": "{card} is {answer}",
  "results.review.empty": "Nothing to review. Perfect round!",
  "results.profile.eyebrow": "Your type",
  "results.traits.title": "Your traits",
  "results.traits.note": "Each starts at 50%, which is neutral.",
  "results.trait.unseen": "not seen yet",
  "results.recommend.title": "You may enjoy",
  "results.recommend.match": "{percent}% match",
  "results.recommend.note":
    "Match is the average of your trait scores, weighted by how strongly each item has that trait.",

  "state.loading.title": "Loading",
  "state.loading.body": "Getting the cards ready.",
  "state.error.title": "Something went wrong",
  "state.error.body": "The cards could not be loaded. Please try again.",
  "state.error.retry": "Try again",
  "state.empty.title": "No cards here yet",
  "state.empty.body": "This game has no cards to play. Pick another one.",
  "state.empty.exit": "Back",
  "state.resume.title": "Welcome back",
  "state.resume.body": "You have answered {answered} of {total} cards.",
  "state.resume.continue": "Keep going",
  "state.resume.restart": "Start over",
} as const satisfies Readonly<Record<string, string>>;
