# Spec F, Phase 5: written lessons, quizzes and modules

**Status:** DRAFT for Sean, 2026-12-28. No code yet. Extends `SPEC-F-team-hub.md` and
replaces its Phase 5 row. All hard rules in Spec F §1.5 and gating in §5 still apply.

**Sean, Dec 28:** written material and quizzes must be uploadable, not only video, and
documents and videos must be organized into modules such as table service, wine knowledge,
beer knowledge and menu training.

## What changes for people

**Staff** open Team Hub and see two tabs: **What's new** (today's feed) and **Training**
(modules). A module is an ordered list that can mix written lessons, videos and quizzes,
with a progress bar.

**Managers** can:
1. Write a lesson, paste text, or upload a Word, PDF or text file. The file becomes an
   editable draft that reads well on a phone.
2. Add a quiz to any lesson, or make a quiz its own item in a module.
3. Build modules, put lessons in order, and use one lesson in several modules.
4. Edit, archive and restore lessons (missing today).
5. Assign a module to people or a department with an optional due date.
6. See who finished what.

Contributors can draft lessons and quizzes. Only managers publish, assign and build modules.

## Already in the code (reuse)

- `TeamModule`, `TeamModuleItem`, `TeamAssignment`, `TeamLessonProgress` exist in the schema
  with no screens. `TeamLesson.mediaAssetId` is already optional.
- `unpdf` (PDF text) and the Anthropic SDK are already dependencies. Word import needs one new
  library; `mammoth` is the candidate. Check its current docs, license and upkeep first.
- `teamDb`, `requireTeamAccess`, `visibleLessonFilter`, `TeamActionLog`.

## Data (one additive migration; Sean runs it)

- `TeamLesson.body String?`: Markdown. A lesson needs a body, a ready video, or a quiz.
- `TeamQuizQuestion`: restaurantId, lessonId, position, prompt, options (2 to 6 strings),
  answerIndex, explanation (optional). Composite tenant foreign key to the lesson.
- `TeamQuizAttempt`: restaurantId, membershipId, lessonId, lessonVersion, answers, score,
  passed, createdAt. Attempts are kept, never overwritten.
- `TeamModule`: add `position Int` and `status` (DRAFT, PUBLISHED). Existing `archived` stays.
- Leave `checkPrompt`, `checkOptions` and `checkAnswer` unused; the questions table replaces them.
- Match the row-level-security treatment of existing tables for every new table.

## Rules

1. **Publishing without video.** `publishTeamLesson` currently requires READY media. New rule:
   if a video is attached it must be READY; otherwise body or quiz must be present.
2. **Feed.** Written lessons show as a readable card, never an empty video player. A lesson
   can be marked module-only so onboarding material does not flood What's new.
3. **Import.** 10 MB limit, checked by content as well as extension. Text is extracted on the
   server, saved as DRAFT, and the original file is discarded. A scanned PDF with no text gets
   a plain message, not a blank lesson. Extraction never changes facts or fills gaps.
4. **Quiz import.** Paste or upload questions. AI may only structure what is in the text. A
   question with no marked answer is flagged and blocks publishing until a manager sets it.
   Optional "Draft questions from this lesson" uses that lesson only. A person reviews both.
5. **Markdown is sanitized.** No raw HTML, scripts or remote embeds.
6. **Answers stay on the server.** Never send `answerIndex` before submission. Grade on the
   server and rate-limit submissions.
7. **Pass mark** defaults to 80%, unlimited retakes. After an attempt, show which were missed
   with the explanation.
8. **Done means:** video at 90% watched (as today); written lesson after the reader reaches the
   end and taps "I've read this"; quiz passed. A lesson with several parts needs all of them.
   Skills flagged `requiresDemo` also need a manager's mark.
9. **Edits.** Minor edit keeps progress. Material change bumps the version and asks for that
   lesson again in active assignments.
10. **Visibility.** Modules use the same department and managers-only checks as lessons. A
    module holding a managers-only lesson must be managers-only. Hidden items return 404 and
    are not counted in anyone's progress.
11. **Reordering** runs in one transaction because `(moduleId, position)` is unique.
12. **Due dates** are venue-local. Nothing texts or emails staff in this phase.

## Starter modules

Created as empty drafts by a manager button, not by the migration: Table service, Wine
knowledge, Beer knowledge, Menu training, Spirits and cocktails. All can be renamed or removed.

## Build order (Codex, one PR each, fresh Claude review before release)

| PR | Delivers |
|---|---|
| 5A | Migration; written lessons; paste and file import; edit, archive, restore |
| 5B | Modules: build, order, publish; staff Training tab; starter modules |
| 5C | Quizzes: write, import, take, grade |
| 5D | Assignments, due dates, manager progress screen, skill sign-off |

5A and 5B together are enough to start loading content.

## Tests that must exist

- Second restaurant cannot read or write any lesson, question, attempt, module or assignment.
- A written lesson publishes without video; one with a processing or failed video does not.
- Quiz payload to the browser holds no answers; a forged score is ignored.
- Managers-only items are absent from modules, counts, search and direct links for others.
- Script tags and HTML in an imported file never render.
- Wrong file type, oversize file and scanned PDF each fail with a clear message.
- Reorder, reuse in two modules, material versus minor edit, retake after a fail.
- Existing video feed, links and progress behave as before.

## Not in this phase

Viewing original PDFs or images in the app (needs private file storage), certificates,
reminders by text, Spirit Vault links, Toast roster sync, Hospitality Moments.
