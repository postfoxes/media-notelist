// View registry: route name -> view function (all placeholders replaced by Langkah 07).
import { searchView } from './search.js';
import { diaryView } from './diary.js';
import { newEntryView, editEntryView } from './editor.js';
import { entryDetailView, titleView } from './detail.js';
import { storyView } from './story.js';
import { longReviewView } from './longreview.js';
import { slidesView } from './slides.js';
import { settingsView } from './settings.js';
import { statsView } from './stats.js';
import { rankingsView, rankingView } from './rankings.js';
import { rankingStoryView } from './rankingstory.js';
import { showView, manualNewView, titleEditView } from './titles.js';

export const views = {
  diary: () => diaryView(),
  search: () => ({
    title: 'Cari',
    body: searchView(),
  }),
  entryNew: newEntryView,
  entryDetail: entryDetailView,
  entryEdit: editEntryView,
  title: titleView,
  titleEdit: titleEditView,
  manualNew: manualNewView,
  show: showView,
  story: storyView,
  longReview: longReviewView,
  slides: slidesView,
  stats: statsView,
  rankings: rankingsView,
  ranking: rankingView,
  rankingStory: rankingStoryView,
  settings: settingsView,
};
